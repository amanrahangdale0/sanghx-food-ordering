import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { MapPin, Phone, CheckCircle, Navigation, Package, Loader2 } from 'lucide-react';

interface DeliveryActiveOrderProps {
  partnerId: string;
}

export const DeliveryActiveOrder: React.FC<DeliveryActiveOrderProps> = ({ partnerId }) => {
  const { toast } = useToast();
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (partnerId) {
      fetchActiveOrder();
      
      const channel = supabase
        .channel('public:orders:active')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'orders',
            filter: `delivery_partner_id=eq.${partnerId}`
          },
          (payload) => {
            fetchActiveOrder();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [partnerId]);

  const fetchActiveOrder = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          restaurants (
            name,
            address,
            phone
          ),
          order_items (
            quantity,
            price,
            menu_items (name)
          )
        `)
        .eq('delivery_partner_id', partnerId)
        .in('status', ['ready_for_pickup', 'picked_up']) // Active statuses for driver
        .maybeSingle();

      if (error) throw error;
      setActiveOrder(data);
    } catch (error) {
      console.error('Error fetching active order:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (newStatus: string) => {
    if (!activeOrder) return;
    setUpdating(true);

    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', activeOrder.id);

      if (error) throw error;

      toast({
        title: "Status Updated",
        description: `Order marked as ${newStatus.replace('_', ' ')}.`,
      });

      // Optimistic update
      setActiveOrder({ ...activeOrder, status: newStatus });
      
      if (newStatus === 'delivered') {
          setActiveOrder(null); // Clear from active view
      }

    } catch (error: any) {
      console.error('Error updating status:', error);
      toast({
        title: "Update Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUpdating(false);
    }
  };

  const openMap = (address: string) => {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
  };

  if (loading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (!activeOrder) {
    return (
      <GlassCard className="p-10 text-center text-muted-foreground">
        <Package className="w-12 h-12 mx-auto mb-4 opacity-20" />
        <h3 className="text-lg font-medium">No Active Delivery</h3>
        <p>Go to "Available Orders" to accept a new delivery.</p>
      </GlassCard>
    );
  }

  const isPickedUp = activeOrder.status === 'picked_up';

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">Current Delivery</h2>
        <span className="bg-primary text-primary-foreground px-3 py-1 rounded-full text-sm font-medium capitalize">
            {activeOrder.status.replace('_', ' ')}
        </span>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Pickup Details */}
        <GlassCard className={`p-6 space-y-4 ${isPickedUp ? 'opacity-60' : ''}`}>
          <div className="flex items-center gap-2 mb-2">
            <div className="bg-blue-100 p-2 rounded-full">
                <MapPin className="w-5 h-5 text-blue-600" />
            </div>
            <h3 className="font-semibold text-lg">Pickup</h3>
          </div>
          
          <div>
            <div className="font-bold text-lg">{activeOrder.restaurants?.name}</div>
            <p className="text-muted-foreground">{activeOrder.restaurants?.address}</p>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => openMap(activeOrder.restaurants?.address)}>
                <Navigation className="w-4 h-4 mr-2" />
                Navigate
            </Button>
            <Button variant="outline" size="sm" asChild>
                <a href={`tel:${activeOrder.restaurants?.phone}`}>
                    <Phone className="w-4 h-4 mr-2" />
                    Call Restaurant
                </a>
            </Button>
          </div>

          {!isPickedUp && (
              <Button 
                className="w-full mt-4 bg-blue-600 hover:bg-blue-700" 
                size="lg"
                onClick={() => updateStatus('picked_up')}
                disabled={updating}
              >
                {updating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Package className="w-4 h-4 mr-2" />}
                Confirm Pickup
              </Button>
          )}
        </GlassCard>

        {/* Delivery Details */}
        <GlassCard className={`p-6 space-y-4 ${!isPickedUp ? 'opacity-60' : ''}`}>
          <div className="flex items-center gap-2 mb-2">
            <div className="bg-orange-100 p-2 rounded-full">
                <MapPin className="w-5 h-5 text-orange-600" />
            </div>
            <h3 className="font-semibold text-lg">Drop-off</h3>
          </div>
          
          <div>
            <div className="font-bold text-lg">{activeOrder.customer_phone}</div>
            <p className="text-muted-foreground">{activeOrder.delivery_address}</p>
            {activeOrder.delivery_landmark && (
                <p className="text-sm text-muted-foreground mt-1">Near {activeOrder.delivery_landmark}</p>
            )}
            {activeOrder.customer_notes && (
                <div className="mt-2 bg-yellow-50 dark:bg-yellow-900/20 p-2 rounded border border-yellow-200 dark:border-yellow-900 text-sm">
                    <span className="font-semibold">Note:</span> {activeOrder.customer_notes}
                </div>
            )}
          </div>

          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => openMap(activeOrder.delivery_address)}>
                <Navigation className="w-4 h-4 mr-2" />
                Navigate
            </Button>
            <Button variant="outline" size="sm" asChild>
                <a href={`tel:${activeOrder.customer_phone}`}>
                    <Phone className="w-4 h-4 mr-2" />
                    Call Customer
                </a>
            </Button>
          </div>

          {isPickedUp && (
              <Button 
                className="w-full mt-4 bg-green-600 hover:bg-green-700" 
                size="lg"
                onClick={() => updateStatus('delivered')}
                disabled={updating}
              >
                {updating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
                Complete Delivery
              </Button>
          )}
        </GlassCard>
      </div>

      {/* Order Items Summary */}
      <GlassCard className="p-6">
        <h3 className="font-semibold mb-4">Order Summary</h3>
        <div className="space-y-2">
            {activeOrder.order_items?.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between items-center text-sm">
                    <span>{item.quantity}x {item.menu_items?.name}</span>
                </div>
            ))}
        </div>
        <div className="mt-4 pt-4 border-t flex justify-between items-center font-bold">
            <span>Total to Collect (if Cash)</span>
            <span>${activeOrder.total_amount}</span>
        </div>
      </GlassCard>

      {/* Danger Zone */}
      <GlassCard className="p-6 border-destructive/20 bg-destructive/5">
        <h3 className="font-semibold text-destructive flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5" />
            Issues with this delivery?
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
            If you cannot complete this delivery, you can cancel it. It will be reassigned to another partner.
            Please return food to the restaurant if you have already picked it up.
        </p>
        <Button 
            variant="destructive" 
            className="w-full"
            onClick={handleCancel}
            disabled={updating}
        >
            Cancel & Unassign
        </Button>
      </GlassCard>
    </div>
  );
};
