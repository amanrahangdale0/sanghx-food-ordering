import React, { useState, useEffect } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Package, TrendingUp, Clock } from 'lucide-react';
import { NotificationsPanel } from '@/components/ui/notifications';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/components/ui/use-toast';

interface RestaurantOverviewProps {
  restaurant: any;
}

export const RestaurantOverview: React.FC<RestaurantOverviewProps> = ({ restaurant }) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(restaurant?.is_open || false);
  const [stats, setStats] = useState({
    totalOrders: 0,
    revenue: 0,
    avgPrepTime: 0
  });

  useEffect(() => {
    if (restaurant) {
      setIsOpen(restaurant.is_open);
      fetchStats();
    }
  }, [restaurant]);

  const fetchStats = async () => {
    if (!restaurant) return;
    
    // In a real app, this would be an RPC call or aggregated query
    // For now, we'll just set placeholders or simple counts
    const { count } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .eq('restaurant_id', restaurant.id)
        .gte('created_at', new Date().setHours(0,0,0,0)); // Today's orders

    setStats(prev => ({ ...prev, totalOrders: count || 0 }));
  };

  const handleStatusToggle = async (checked: boolean) => {
    if (!restaurant) return;

    try {
      const { data, error } = await supabase.rpc('update_restaurant_status', {
        p_restaurant_id: restaurant.id,
        p_is_open: checked
      });

      if (error) throw error;
      if (data && !data.success) throw new Error(data.message);

      setIsOpen(checked);
      toast({
        title: checked ? "Restaurant Opened" : "Restaurant Closed",
        description: data?.message || (checked 
          ? "Customers can now place orders." 
          : "You are no longer accepting new orders."),
      });
    } catch (error: any) {
      console.error('Error updating status:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to update restaurant status.",
        variant: "destructive",
      });
      // Revert switch state
      setIsOpen(!checked);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <GlassCard className="p-6">
          <div className="flex items-center justify-between space-y-0 pb-2">
            <h3 className="tracking-tight text-sm font-medium">Orders Today</h3>
            <Package className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{stats.totalOrders}</div>
          <p className="text-xs text-muted-foreground">Updated just now</p>
        </GlassCard>
        
        <GlassCard className="p-6">
          <div className="flex items-center justify-between space-y-0 pb-2">
            <h3 className="tracking-tight text-sm font-medium">Revenue (Today)</h3>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">${stats.revenue.toFixed(2)}</div>
          <p className="text-xs text-muted-foreground">+0% from yesterday</p>
        </GlassCard>

        <GlassCard className="p-6">
          <div className="flex items-center justify-between space-y-0 pb-2">
            <h3 className="tracking-tight text-sm font-medium">Avg Prep Time</h3>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">{stats.avgPrepTime}m</div>
          <p className="text-xs text-muted-foreground">Last 30 days</p>
        </GlassCard>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <GlassCard className="p-6">
           <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Restaurant Status</h3>
              <div className="flex items-center space-x-2">
                <Switch 
                    id="restaurant-status" 
                    checked={isOpen}
                    onCheckedChange={handleStatusToggle}
                />
                <Label htmlFor="restaurant-status">
                    {isOpen ? 'Open for Orders' : 'Closed'}
                </Label>
              </div>
           </div>
           <p className="text-sm text-muted-foreground">
             {isOpen 
               ? "Your restaurant is currently visible to customers and accepting orders." 
               : "Your restaurant is currently marked as closed. Customers cannot place orders."}
           </p>
        </GlassCard>
        
        <NotificationsPanel title="Recent Notifications" />
      </div>
    </div>
  );
};
