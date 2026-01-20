import React, { useEffect, useState } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { supabase } from '@/integrations/supabase/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, CheckCircle2, XCircle, ChefHat, PackageCheck } from 'lucide-react';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface RestaurantOrdersProps {
  restaurant: any;
}

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  notes?: string;
}

interface Order {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  created_at: string;
  customer_notes?: string;
  order_items?: OrderItem[]; // We'll need to join this
}

export const RestaurantOrders: React.FC<RestaurantOrdersProps> = ({ restaurant }) => {
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectDialog, setRejectDialog] = useState<{open: boolean, orderId: string | null}>({open: false, orderId: null});
  const [rejectReason, setRejectReason] = useState('');
  const [rejectReasonType, setRejectReasonType] = useState('other');

  useEffect(() => {
    if (restaurant) {
      fetchOrders();
      subscribeToOrders();
    }
  }, [restaurant]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      // Fetch active orders first (not delivered/cancelled/rejected)
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          order_items (
            id,
            name,
            quantity,
            price,
            notes
          )
        `)
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error fetching orders:', error);
      toast({
        title: "Error",
        description: "Failed to load orders.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const subscribeToOrders = () => {
    const channel = supabase
      .channel('restaurant-orders')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        (payload) => {
          // Simplest approach: refetch all to get joined items
          // Optimization: update state directly if just status change
          fetchOrders(); 
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const updateStatus = async (orderId: string, newStatus: string, reason?: string) => {
    try {
      const { data, error } = await supabase.rpc('update_order_status', {
        p_order_id: orderId,
        p_status: newStatus,
        p_rejection_reason: reason || null
      });

      if (error) throw error;
      if (data && !data.success) throw new Error(data.message);

      toast({
        title: "Status Updated",
        description: data?.message || `Order marked as ${newStatus.replace('_', ' ')}.`,
      });
      // State update will happen via realtime subscription
    } catch (error: any) {
      console.error('Error updating status:', error);
      toast({
        title: "Update Failed",
        description: error.message || "Could not update order status.",
        variant: "destructive",
      });
    }
  };

  const handleRejectClick = (orderId: string) => {
    setRejectDialog({ open: true, orderId });
    setRejectReasonType('item_unavailable');
    setRejectReason('');
  };

  const confirmReject = async () => {
    if (!rejectDialog.orderId) return;
    
    let finalReason = '';
    if (rejectReasonType === 'other') {
        finalReason = rejectReason;
    } else if (rejectReasonType === 'item_unavailable') {
        finalReason = 'Item(s) unavailable';
    } else if (rejectReasonType === 'kitchen_busy') {
        finalReason = 'Kitchen too busy / Closing soon';
    } else {
        finalReason = rejectReasonType;
    }

    if (!finalReason.trim()) {
        toast({ title: "Reason required", description: "Please specify a rejection reason.", variant: "destructive" });
        return;
    }
    
    await updateStatus(rejectDialog.orderId, 'rejected', finalReason);
    setRejectDialog({ open: false, orderId: null });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'placed': return <Badge variant="secondary">New</Badge>;
      case 'accepted': return <Badge className="bg-blue-500">Accepted</Badge>;
      case 'preparing': return <Badge className="bg-orange-500">Preparing</Badge>;
      case 'ready_for_pickup': return <Badge className="bg-green-500">Ready</Badge>;
      case 'picked_up': return <Badge className="bg-purple-500">Picked Up</Badge>;
      case 'delivered': return <Badge className="bg-green-700">Delivered</Badge>;
      case 'rejected': return <Badge variant="destructive">Rejected</Badge>;
      case 'cancelled': return <Badge variant="destructive">Cancelled</Badge>;
      default: return <Badge variant="outline">{status}</Badge>;
    }
  };

  const activeOrders = orders.filter(o => !['delivered', 'cancelled', 'rejected'].includes(o.status));
  const pastOrders = orders.filter(o => ['delivered', 'cancelled', 'rejected'].includes(o.status));

  return (
    <div className="space-y-6">
      <GlassCard className="p-6">
        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            Active Orders
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        </h2>
        
        {activeOrders.length === 0 && !loading ? (
           <div className="text-center py-10 text-muted-foreground">
             No active orders at the moment.
           </div>
        ) : (
          <div className="grid gap-4">
            {activeOrders.map(order => (
              <GlassCard key={order.id} className="p-4 border-l-4 border-l-primary">
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold text-lg">#{order.order_number}</span>
                            {getStatusBadge(order.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {format(new Date(order.created_at), 'MMM d, h:mm a')}
                        </p>
                    </div>
                    <div className="text-right">
                        <p className="font-bold text-lg">${order.total_amount.toFixed(2)}</p>
                        <p className="text-xs text-muted-foreground">{order.order_items?.length} items</p>
                    </div>
                </div>

                <div className="space-y-2 mb-4 bg-muted/30 p-3 rounded-md">
                    {order.order_items?.map(item => (
                        <div key={item.id} className="flex justify-between text-sm">
                            <span>{item.quantity}x {item.name}</span>
                            <span>${(item.price * item.quantity).toFixed(2)}</span>
                        </div>
                    ))}
                    {order.customer_notes && (
                        <div className="text-xs italic text-muted-foreground mt-2 border-t pt-2">
                            Note: "{order.customer_notes}"
                        </div>
                    )}
                </div>

                <div className="flex gap-2 justify-end">
                    {order.status === 'placed' && (
                        <>
                            <Button variant="destructive" size="sm" onClick={() => handleRejectClick(order.id)}>
                                <XCircle className="w-4 h-4 mr-2" /> Reject
                            </Button>
                            <Button size="sm" onClick={() => updateStatus(order.id, 'accepted')}>
                                <CheckCircle2 className="w-4 h-4 mr-2" /> Accept
                            </Button>
                        </>
                    )}
                    {order.status === 'accepted' && (
                        <Button size="sm" onClick={() => updateStatus(order.id, 'preparing')}>
                             <ChefHat className="w-4 h-4 mr-2" /> Start Preparing
                        </Button>
                    )}
                    {order.status === 'preparing' && (
                        <Button size="sm" onClick={() => updateStatus(order.id, 'ready_for_pickup')}>
                             <PackageCheck className="w-4 h-4 mr-2" /> Ready for Pickup
                        </Button>
                    )}
                     {order.status === 'ready_for_pickup' && (
                        <div className="text-sm text-muted-foreground italic flex items-center">
                            Waiting for driver pickup...
                        </div>
                    )}
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard className="p-6 opacity-80">
        <h2 className="text-xl font-semibold mb-4">Past Orders</h2>
        <div className="space-y-2">
            {pastOrders.slice(0, 5).map(order => (
                <div key={order.id} className="flex justify-between items-center p-2 border-b last:border-0">
                    <div>
                        <span className="font-medium mr-2">#{order.order_number}</span>
                        {getStatusBadge(order.status)}
                    </div>
                    <span className="text-sm text-muted-foreground">
                        {format(new Date(order.created_at), 'MMM d, h:mm a')}
                    </span>
                </div>
            ))}
            {pastOrders.length === 0 && <p className="text-sm text-muted-foreground">No past orders.</p>}
        </div>
      </GlassCard>

      <Dialog open={rejectDialog.open} onOpenChange={(open) => !open && setRejectDialog({open: false, orderId: null})}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Reject Order</DialogTitle>
                <DialogDescription>
                    Please specify why you cannot accept this order.
                </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label>Reason</Label>
                    <Select value={rejectReasonType} onValueChange={setRejectReasonType}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a reason" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="item_unavailable">Item(s) Unavailable</SelectItem>
                            <SelectItem value="kitchen_busy">Kitchen Too Busy / Closing</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                
                {rejectReasonType === 'other' && (
                    <div className="space-y-2">
                        <Label>Details</Label>
                        <Textarea 
                            placeholder="Please explain..." 
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                        />
                    </div>
                )}
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setRejectDialog({open: false, orderId: null})}>Cancel</Button>
                <Button variant="destructive" onClick={confirmReject}>Reject Order</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
