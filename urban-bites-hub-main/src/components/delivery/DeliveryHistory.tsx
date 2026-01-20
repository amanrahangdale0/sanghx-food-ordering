import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { Loader2, Calendar, DollarSign } from 'lucide-react';
import { format } from 'date-fns';

interface DeliveryHistoryProps {
  partnerId: string;
}

export const DeliveryHistory: React.FC<DeliveryHistoryProps> = ({ partnerId }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (partnerId) {
      fetchHistory();
    }
  }, [partnerId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          restaurants (name)
        `)
        .eq('delivery_partner_id', partnerId)
        .in('status', ['delivered', 'cancelled'])
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setOrders(data || []);
    } catch (error) {
      console.error('Error fetching history:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  }

  if (orders.length === 0) {
    return (
      <GlassCard className="p-10 text-center text-muted-foreground">
        No delivery history found.
      </GlassCard>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold mb-4">Past Deliveries</h2>
      <div className="space-y-4">
        {orders.map(order => (
          <GlassCard key={order.id} className="p-4 flex flex-col md:flex-row justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase ${
                    order.status === 'delivered' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                }`}>
                    {order.status}
                </span>
                <span className="text-sm text-muted-foreground flex items-center">
                    <Calendar className="w-3 h-3 mr-1" />
                    {format(new Date(order.created_at), 'MMM d, yyyy h:mm a')}
                </span>
              </div>
              <div className="font-medium">{order.restaurants?.name}</div>
              <div className="text-sm text-muted-foreground truncate max-w-md">{order.delivery_address}</div>
            </div>
            
            <div className="flex flex-col items-end justify-center min-w-[100px]">
                <div className="text-lg font-bold flex items-center text-green-600">
                    <DollarSign className="w-4 h-4" />
                    {order.delivery_fee}
                </div>
                <div className="text-xs text-muted-foreground">Earnings</div>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
