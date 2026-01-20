import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { MapPin, Clock, ArrowRight, Loader2, XCircle } from 'lucide-react';

interface DeliveryAvailableOrdersProps {
  partnerId: string;
  isOnline: boolean;
}

export const DeliveryAvailableOrders: React.FC<DeliveryAvailableOrdersProps> = ({ partnerId, isOnline }) => {
  const { toast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState<string | null>(null);

  useEffect(() => {
    if (isOnline) {
      fetchAvailableOrders();
      
      // Subscribe to new orders
      const channel = supabase
        .channel('public:orders')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'orders',
            filter: 'status=eq.ready_for_pickup'
          },
          (payload) => {
            fetchAvailableOrders();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [isOnline]);

  const fetchAvailableOrders = async () => {
    try {
      setLoading(true);
      // Fetch orders that are ready for pickup and have no delivery partner assigned
      // Note: We need to join with restaurants to get address
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          restaurants (
            name,
            address,
            phone
          )
        `)
        .eq('status', 'ready_for_pickup')
        .is('delivery_partner_id', null)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error fetching available orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClaimOrder = async (orderId: string) => {
    try {
      setClaiming(orderId);
      
      const { data, error } = await supabase.rpc('claim_order', {
        _order_id: orderId
      });

      if (error) throw error;
      
      // Check for custom error message from RPC (e.g. rate limit)
      if (data && data.success === false) {
        throw new Error(data.message);
      }

      toast({
        title: "Order Claimed!",
        description: "Please proceed to the restaurant for pickup.",
      });

      // Remove from list immediately
      setOrders(orders.filter(o => o.id !== orderId));
      
      // Ideally, switch tab to 'Active' or let the parent component handle it
      // For now, we just refresh the list

    } catch (error: any) {
      console.error('Error claiming order:', error);
      toast({
        title: "Failed to claim order",
        description: error.message,
        variant: "destructive",
      });
      fetchAvailableOrders(); // Refresh to see if it was taken
    } finally {
      setClaiming(null);
    }
  };

  const handleRejectOrder = async (orderId: string) => {
    try {
      // Optimistically remove from list
      setOrders(orders.filter(o => o.id !== orderId));

      const { data, error } = await supabase.rpc('reject_delivery_request', {
        p_order_id: orderId
      });

      if (error) throw error;
      
      if (data && data.success === false) {
        // If it failed (e.g. rate limit), maybe show a toast
        toast({
          title: "Warning",
          description: data.message,
          variant: "destructive",
        });
        // Refresh orders
        fetchAvailableOrders();
      } else {
         // Check for cooldown
         if (data.cooldown) {
           toast({
             title: "Cooldown Activated",
             description: data.message, // "You have been placed on a 30-minute cooldown..."
             variant: "destructive",
           });
           // Trigger profile update to reflect new offline status
           if (onProfileUpdate) onProfileUpdate();
         } else {
           toast({
             title: "Order Rejected",
             description: "You won't see this order again for a while.",
           });
         }
      }

    } catch (error: any) {
      console.error('Error rejecting order:', error);
      toast({
        title: "Error",
        description: "Failed to reject order.",
        variant: "destructive",
      });
      fetchAvailableOrders();
    }
  };

  if (!isOnline) {
    return (
      <GlassCard className="p-10 text-center flex flex-col items-center justify-center space-y-4">
        <div className="bg-muted p-4 rounded-full">
          <Clock className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-xl font-semibold">You are currently Offline</h3>
        <p className="text-muted-foreground max-w-md">
          Go online to start receiving delivery requests.
        </p>
      </GlassCard>
    );
  }

  if (loading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (orders.length === 0) {
    return (
      <GlassCard className="p-10 text-center text-muted-foreground">
        No orders currently available. Refreshing automatically...
      </GlassCard>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold mb-4">Available for Pickup ({orders.length})</h2>
      <div className="grid gap-4">
        {orders.map(order => (
          <GlassCard key={order.id} className="p-5 flex flex-col md:flex-row justify-between gap-4 animate-in fade-in slide-in-from-bottom-2">
            <div className="space-y-3 flex-1">
              <div className="flex items-center justify-between">
                <span className="bg-primary/10 text-primary px-2 py-1 rounded text-xs font-bold uppercase tracking-wider">
                  Order #{order.id.slice(0, 8)}
                </span>
                <span className="font-bold text-lg text-green-500">
                  ${order.delivery_fee} Earning
                </span>
              </div>
              
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-muted-foreground uppercase font-semibold">Pickup From</div>
                  <div className="font-medium flex items-start gap-2">
                    <MapPin className="w-4 h-4 mt-1 text-primary shrink-0" />
                    <div>
                      <div className="font-bold">{order.restaurants?.name}</div>
                      <div className="text-sm text-muted-foreground">{order.restaurants?.address}</div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-muted-foreground uppercase font-semibold">Deliver To</div>
                  <div className="font-medium flex items-start gap-2">
                    <MapPin className="w-4 h-4 mt-1 text-orange-500 shrink-0" />
                    <div>
                      <div className="text-sm">{order.delivery_address}</div>
                      {order.delivery_landmark && (
                        <div className="text-xs text-muted-foreground">Near {order.delivery_landmark}</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end md:w-48 gap-2">
              <Button
                variant="outline"
                size="lg"
                className="w-full md:w-auto border-destructive text-destructive hover:bg-destructive/10"
                onClick={() => handleRejectOrder(order.id)}
                disabled={claiming === order.id}
              >
                <XCircle className="w-4 h-4 mr-2" />
                Reject
              </Button>
              <Button 
                className="w-full md:w-auto" 
                size="lg"
                onClick={() => handleClaimOrder(order.id)}
                disabled={claiming === order.id}
              >
                {claiming === order.id ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <ArrowRight className="w-4 h-4 mr-2" />
                )}
                Accept Order
              </Button>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
