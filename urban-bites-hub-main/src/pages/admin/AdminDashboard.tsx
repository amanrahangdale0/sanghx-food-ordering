import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Users, Store, Bike, Package, TrendingUp, ShieldCheck, Clock, CheckCircle, XCircle, Loader2, DollarSign, BarChart2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import Navbar from '@/components/layout/Navbar';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AdminManagement } from '@/components/admin/AdminManagement';
import { MenuApprovals } from '@/components/admin/MenuApprovals';
import LiveOrderMap from '@/components/admin/LiveOrderMap';
import FinancePanel from '@/components/admin/FinancePanel';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { Button } from '@/components/ui/button';
import { Database } from '@/integrations/supabase/types';

type Restaurant = Database['public']['Tables']['restaurants']['Row'];
type DeliveryPartner = Database['public']['Tables']['delivery_partners']['Row'];
type Order = Database['public']['Tables']['orders']['Row'];
type SystemError = Database['public']['Tables']['system_errors']['Row'] & { count?: number; last_seen?: string };

const AdminDashboard = () => {
  const [pendingRestaurants, setPendingRestaurants] = useState<Restaurant[]>([]);
  const [pendingPartners, setPendingPartners] = useState<DeliveryPartner[]>([]);
  const [ordersInProgress, setOrdersInProgress] = useState<Pick<Order, 'id' | 'order_number' | 'status' | 'restaurant_id' | 'delivery_partner_id' | 'created_at'>[]>([]);
  const [managedRestaurants, setManagedRestaurants] = useState<Pick<Restaurant, 'id' | 'name' | 'is_active' | 'is_approved' | 'owner_id' | 'created_at'>[]>([]);
  const [managedPartners, setManagedPartners] = useState<Pick<DeliveryPartner, 'id' | 'user_id' | 'vehicle_type' | 'vehicle_number' | 'is_active' | 'is_online' | 'is_approved' | 'created_at'>[]>([]);
  const [stats, setStats] = useState({
    totalOrders: 0,
    ordersToday: 0,
    ordersInProgress: 0,
    ordersLast7Days: 0,
    avgDeliveryTimeMinutes: 0,
    cancellationRate: 0,
    activeRestaurants: 0,
    activePartners: 0,
    pendingApprovals: 0,
    errorCountLast24h: 0,
    errorToOrderHealthRatio: 1,
    revenueToday: 0,
    revenueWeek: 0,
    dailyStats: [] as any[]
  });
  const [analytics, setAnalytics] = useState({
    ordersByHour: [],
    restaurantShare: []
  });
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [selectedErrorCode, setSelectedErrorCode] = useState<string | null>(null);
  const [selectedErrorDetails, setSelectedErrorDetails] = useState<any[] | null>(null);
  const [orderActionId, setOrderActionId] = useState<string | null>(null);
  const [reassignSelections, setReassignSelections] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    try {
      const { data: restaurants = [] } = await supabase.from('restaurants').select('*').eq('is_approved', false);
      const { data: partners = [] } = await supabase.from('delivery_partners').select('*').eq('is_approved', false);
      
      // Use RPC for aggregated stats
      const { data: adminStats, error: adminStatsError } = await supabase.rpc('get_admin_stats');
      const { data: analyticsData } = await supabase.rpc('get_analytics_stats');

      const { count: orderCount } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true });

      const { count: activeRestaurantCount } = await supabase.from('restaurants').select('*', { count: 'exact', head: true }).eq('is_approved', true);
      const { count: activePartnerCount } = await supabase.from('delivery_partners').select('*', { count: 'exact', head: true }).eq('is_approved', true);

      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      const { count: ordersInProgressCount } = await supabase
        .from('orders')
        .select('*', { count: 'exact', head: true })
        .not('status', 'in', '("delivered","cancelled","rejected")');

      const { data: errorSummary } = await supabase
        .from('system_errors')
        .select('error_code, count:count(*), last_seen:max(created_at)')
        .gte('created_at', twentyFourHoursAgo)
        .group('error_code')
        .order('count', { ascending: false });

      if (adminStatsError) {
        console.error('Error fetching admin stats RPC:', adminStatsError);
      }

      const ordersLast7DaysValue = adminStats?.orders_week || 0;
      const errorCountLast24h = adminStats?.error_count_today || 0;

      const ordersForHealthRatio = ordersLast7DaysValue || orderCount || 1;
      const errorToOrderHealthRatio = Math.max(
        0,
        1 - errorCountLast24h / Math.max(ordersForHealthRatio, 1)
      );

      const { data: inProgressOrders } = await supabase
        .from('orders')
        .select('id, order_number, status, restaurant_id, delivery_partner_id, created_at')
        .not('status', 'in', '("delivered","cancelled","rejected")')
        .order('created_at', { ascending: false })
        .limit(50);
      
      // Remove manual fallbacks for today/week/avg stats since RPC handles it
      // Keep simple error handling for RPC result
      if (adminStatsError) {
         toast({ title: 'Error fetching stats', description: adminStatsError.message, variant: 'destructive' });
      }

      const { data: restaurantsManaged } = await supabase
        .from('restaurants')
        .select('id, name, is_active, is_approved, owner_id, created_at')
        .eq('is_approved', true)
        .order('created_at', { ascending: false })
        .limit(50);

      const { data: partnersManaged } = await supabase
        .from('delivery_partners')
        .select('id, user_id, vehicle_type, vehicle_number, is_active, is_online, is_approved, created_at')
        .eq('is_approved', true)
        .order('created_at', { ascending: false })
        .limit(50);

      setPendingRestaurants(restaurants || []);
      setPendingPartners(partners || []);
      setOrdersInProgress(inProgressOrders || []);
      setManagedRestaurants(restaurantsManaged || []);
      setManagedPartners(partnersManaged || []);
      setStats({
        totalOrders: orderCount || 0,
        ordersToday: adminStats?.orders_today || 0,
        ordersInProgress: ordersInProgressCount || 0,
        ordersLast7Days: ordersLast7DaysValue || 0,
        avgDeliveryTimeMinutes: adminStats?.avg_delivery_time || 0,
        cancellationRate: adminStats?.cancellation_rate || 0,
        activeRestaurants: activeRestaurantCount || 0,
        activePartners: activePartnerCount || 0,
        pendingApprovals: (restaurants?.length || 0) + (partners?.length || 0),
        errorCountLast24h,
        errorToOrderHealthRatio,
        revenueToday: adminStats?.revenue_today || 0,
        revenueWeek: adminStats?.revenue_week || 0,
        dailyStats: adminStats?.daily_stats || []
      });
      if (analyticsData) {
        setAnalytics({
          ordersByHour: analyticsData.orders_by_hour || [],
          restaurantShare: analyticsData.restaurant_share || []
        });
      }
      setErrors(errorSummary || []);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const handleSimulateCron = async () => {
    try {
      const { error } = await supabase.rpc('cancel_stale_orders');
      if (error) throw error;
      toast({
        title: "Success",
        description: "Stale orders cleanup job triggered.",
      });
      fetchData(); // Refresh stats
    } catch (error) {
      console.error('Error running cron:', error);
      toast({
        title: "Error",
        description: "Failed to run cleanup job.",
        variant: "destructive"
      });
    }
  };

  useEffect(() => { fetchData(); }, [fetchData]);

  // Use Edge Function for approval (handles rate limits via RPC + emails)
  const handleApproveRestaurant = async (restaurantId: string, ownerId: string) => {
    setProcessingId(restaurantId);
    try {
      const { data, error } = await supabase.functions.invoke('admin-approve', {
        body: {
          type: 'restaurant',
          targetId: restaurantId,
          userId: ownerId,
          action: 'approve'
        }
      });

      if (error) throw error;
      if (data && !data.success) throw new Error(data.message);

      toast({ title: 'Restaurant approved!', description: data?.message || 'Restaurant approved successfully.' });
      fetchData();
    } catch (err: any) {
      console.error('Error approving restaurant:', err);
      toast({ title: 'Approval failed', description: err.message || 'Failed to approve restaurant', variant: 'destructive' });
    } finally {
      setProcessingId(null);
    }
  };

  // Use Edge Function for approval (handles rate limits via RPC + emails)
  const handleApprovePartner = async (partnerId: string, userId: string) => {
    setProcessingId(partnerId);
    try {
      const { data, error } = await supabase.functions.invoke('admin-approve', {
        body: {
          type: 'delivery_partner',
          targetId: partnerId,
          userId: userId,
          action: 'approve'
        }
      });

      if (error) throw error;
      if (data && !data.success) throw new Error(data.message);

      toast({ title: 'Delivery partner approved!', description: data?.message || 'Partner approved successfully.' });
      fetchData();
    } catch (err: any) {
      console.error('Error approving partner:', err);
      toast({ title: 'Approval failed', description: err.message || 'Failed to approve partner', variant: 'destructive' });
    } finally {
      setProcessingId(null);
    }
  };

  const statCards = [
    { label: 'Revenue Today', value: `$${stats.revenueToday.toLocaleString()}`, icon: DollarSign, color: 'bg-green-500/20 text-green-600' },
    { label: 'Revenue (7 Days)', value: `$${stats.revenueWeek.toLocaleString()}`, icon: DollarSign, color: 'bg-green-500/20 text-green-600' },
    { label: 'Orders Today (since midnight)', value: stats.ordersToday.toString(), icon: Package, color: 'bg-primary/20 text-primary' },
    { label: 'Orders In Progress', value: stats.ordersInProgress.toString(), icon: Clock, color: 'bg-yellow-500/20 text-yellow-600' },
    { label: 'Orders Last 7 Days', value: stats.ordersLast7Days.toString(), icon: TrendingUp, color: 'bg-emerald-500/20 text-emerald-600' },
    { label: 'Avg Delivery Time (min, 7 days)', value: stats.avgDeliveryTimeMinutes.toString(), icon: Clock, color: 'bg-blue-500/20 text-blue-600' },
    { label: 'Active Restaurants', value: stats.activeRestaurants.toString(), icon: Store, color: 'bg-accent/20 text-accent' },
    { label: 'Active Partners', value: stats.activePartners.toString(), icon: Bike, color: 'bg-secondary/20 text-secondary' },
    { label: 'Errors Last 24h', value: stats.errorCountLast24h.toString(), icon: XCircle, color: 'bg-red-500/20 text-red-600' },
    {
      label: 'Health Ratio (7 days)',
      value: `${Math.round(stats.errorToOrderHealthRatio * 100)}%`,
      icon: ShieldCheck,
      color: 'bg-emerald-500/20 text-emerald-600',
    },
    { label: 'Pending Approvals', value: stats.pendingApprovals.toString(), icon: Users, color: 'bg-purple-500/20 text-purple-600' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-primary" />
            <div>
              <h1 className="text-3xl font-display font-bold text-foreground">Admin Dashboard</h1>
              <p className="text-muted-foreground">Manage approvals, monitor system health, and oversee operations.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleSimulateCron}>
              <Clock className="w-4 h-4 mr-2" />
              Cleanup Stale Orders
            </Button>
            <AnimatedButton onClick={() => {
              setLoading(true);
              fetchData();
            }}>
              Refresh Data
            </AnimatedButton>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-8">
          {statCards.map((stat, index) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.1 }}>
              <GlassCard className="p-6">
                <div className={`w-12 h-12 rounded-xl ${stat.color} flex items-center justify-center mb-4`}><stat.icon className="w-6 h-6" /></div>
                <p className="text-2xl font-display font-bold text-foreground">{stat.value}</p>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
              </GlassCard>
            </motion.div>
          ))}
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          <GlassCard className="p-6">
            <div className="flex items-center justify-between mb-6">
               <h3 className="text-lg font-semibold flex items-center gap-2">
                 <BarChart2 className="w-5 h-5 text-primary" />
                 Revenue Trend (Last 7 Days)
               </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailyStats}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="date" fontSize={12} tickFormatter={(value) => new Date(value).toLocaleDateString(undefined, { weekday: 'short' })} />
                  <YAxis fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                    formatter={(value: any) => [`$${value}`, 'Revenue']}
                    labelFormatter={(label) => new Date(label).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  />
                  <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-8">
          <GlassCard className="p-6 col-span-1">
            <div className="flex items-center justify-between mb-6">
               <h3 className="text-lg font-semibold flex items-center gap-2">
                 <BarChart2 className="w-5 h-5 text-primary" />
                 Order Volume (7 Days)
               </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailyStats}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="date" fontSize={12} tickFormatter={(value) => new Date(value).toLocaleDateString(undefined, { weekday: 'short' })} />
                  <YAxis fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                  />
                  <Bar dataKey="orders" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="p-6 col-span-1">
            <div className="flex items-center justify-between mb-6">
               <h3 className="text-lg font-semibold flex items-center gap-2">
                 <Clock className="w-5 h-5 text-primary" />
                 Peak Hours
               </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.ordersByHour}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="hour" fontSize={12} tickFormatter={(h) => `${h}:00`} />
                  <YAxis fontSize={12} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'rgba(255, 255, 255, 0.9)', borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                  />
                  <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <GlassCard className="p-6 col-span-1">
            <div className="flex items-center justify-between mb-6">
               <h3 className="text-lg font-semibold flex items-center gap-2">
                 <TrendingUp className="w-5 h-5 text-primary" />
                 Restaurant Share
               </h3>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.restaurantShare}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {analytics.restaurantShare.map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6'][index % 5]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </div>

        <GlassCard className="p-6">
          <Tabs defaultValue="restaurants">
            <TabsList className="mb-6">
              <TabsTrigger value="restaurants">Restaurants ({pendingRestaurants.length})</TabsTrigger>
              <TabsTrigger value="partners">Partners ({pendingPartners.length})</TabsTrigger>
              <TabsTrigger value="menu">Menu Approvals</TabsTrigger>
              <TabsTrigger value="finance">Finance</TabsTrigger>
              <TabsTrigger value="orders">Orders ({ordersInProgress.length})</TabsTrigger>
              <TabsTrigger value="errors">Errors ({errors.length})</TabsTrigger>
              <TabsTrigger value="admins">Admins</TabsTrigger>
            </TabsList>
            <TabsContent value="admins">
              <AdminManagement />
            </TabsContent>
            <TabsContent value="menu">
              <MenuApprovals />
            </TabsContent>
            <TabsContent value="finance">
              <FinancePanel />
            </TabsContent>
            <TabsContent value="restaurants">
              <div className="space-y-6">
                <div>
                  {pendingRestaurants.length === 0 ? (
                    <p className="text-center py-12 text-muted-foreground">No pending approvals</p>
                  ) : (
                    pendingRestaurants.map((r) => (
                      <div key={r.id} className="flex items-center justify-between p-4 bg-muted/30 rounded-xl mb-2">
                        <div>
                          <h3 className="font-semibold">{r.name}</h3>
                          <p className="text-sm text-muted-foreground">{r.address}</p>
                        </div>
                        <AnimatedButton
                          size="sm"
                          variant="primary"
                          onClick={() => handleApproveRestaurant(r.id, r.owner_id)}
                          disabled={processingId === r.id}
                        >
                          {processingId === r.id ? (
                            <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                          ) : (
                            <CheckCircle className="w-4 h-4 mr-1" />
                          )}
                          {processingId === r.id ? 'Approving...' : 'Approve'}
                        </AnimatedButton>
                      </div>
                    ))
                  )}
                </div>
                {managedRestaurants.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground mb-2">Managed restaurants</p>
                    <div className="space-y-2">
                      {managedRestaurants.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 p-4 bg-muted/30 rounded-xl"
                        >
                          <div>
                            <h3 className="font-semibold">{r.name}</h3>
                            <p className="text-xs text-muted-foreground">
                              {r.is_active ? 'Active' : 'Suspended'} • Joined{' '}
                              {new Date(r.created_at).toLocaleString()}
                            </p>
                          </div>
                          <AnimatedButton
                            size="sm"
                            variant={r.is_active ? 'outline' : 'secondary'}
                            disabled={processingId === r.id || !r.is_active}
                            onClick={async () => {
                              if (!r.is_active) return;
                              setProcessingId(r.id);
                              try {
                                const { data, error } = await supabase.functions.invoke('admin-intervention', {
                                  body: {
                                    action: 'suspend_restaurant',
                                    targetId: r.id,
                                    userId: r.owner_id,
                                  },
                                });
                                if (error || !data?.success) {
                                  toast({ title: 'Failed to suspend restaurant', variant: 'destructive' });
                                } else {
                                  toast({ title: 'Restaurant suspended successfully' });
                                  fetchData();
                                }
                              } catch (err) {
                                console.error('Error suspending restaurant:', err);
                                toast({ title: 'An error occurred', variant: 'destructive' });
                              } finally {
                                setProcessingId(null);
                              }
                            }}
                          >
                            {processingId === r.id ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                Suspending...
                              </>
                            ) : r.is_active ? (
                              'Suspend'
                            ) : (
                              'Suspended'
                            )}
                          </AnimatedButton>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
            <TabsContent value="partners">
              <div className="space-y-6">
                <div>
                  {pendingPartners.length === 0 ? (
                    <p className="text-center py-12 text-muted-foreground">No pending approvals</p>
                  ) : (
                    pendingPartners.map((p) => (
                      <div key={p.id} className="flex items-center justify-between p-4 bg-muted/30 rounded-xl mb-2">
                        <div>
                          <p className="text-sm text-muted-foreground">
                            {p.vehicle_type} • {p.vehicle_number}
                          </p>
                        </div>
                        <AnimatedButton
                          size="sm"
                          variant="primary"
                          onClick={() => handleApprovePartner(p.id, p.user_id)}
                          disabled={processingId === p.id}
                        >
                          {processingId === p.id ? (
                            <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                          ) : (
                            <CheckCircle className="w-4 h-4 mr-1" />
                          )}
                          {processingId === p.id ? 'Approving...' : 'Approve'}
                        </AnimatedButton>
                      </div>
                    ))
                  )}
                </div>
                {managedPartners.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-muted-foreground mb-2">Managed delivery partners</p>
                    <div className="space-y-2">
                      {managedPartners.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 p-4 bg-muted/30 rounded-xl"
                        >
                          <div>
                            <p className="font-medium">
                              {p.vehicle_type} • {p.vehicle_number}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {p.is_active ? 'Active' : 'Suspended'} •{' '}
                              {p.is_online ? 'Online' : 'Offline'} • Joined{' '}
                              {new Date(p.created_at).toLocaleString()}
                            </p>
                          </div>
                          <AnimatedButton
                            size="sm"
                            variant={p.is_active ? 'outline' : 'secondary'}
                            disabled={processingId === p.id || !p.is_active}
                            onClick={async () => {
                              if (!p.is_active) return;
                              setProcessingId(p.id);
                              try {
                                const { data, error } = await supabase.functions.invoke('admin-intervention', {
                                  body: {
                                    action: 'suspend_delivery_partner',
                                    targetId: p.id,
                                    userId: p.user_id,
                                  },
                                });
                                if (error || !data?.success) {
                                  toast({ title: 'Failed to suspend delivery partner', variant: 'destructive' });
                                } else {
                                  toast({ title: 'Delivery partner suspended successfully' });
                                  fetchData();
                                }
                              } catch (err) {
                                console.error('Error suspending delivery partner:', err);
                                toast({ title: 'An error occurred', variant: 'destructive' });
                              } finally {
                                setProcessingId(null);
                              }
                            }}
                          >
                            {processingId === p.id ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                                Suspending...
                              </>
                            ) : p.is_active ? (
                              'Suspend'
                            ) : (
                              'Suspended'
                            )}
                          </AnimatedButton>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
            <TabsContent value="orders">
              <div className="mb-6">
                <LiveOrderMap />
              </div>
              {ordersInProgress.length === 0 ? (
                <p className="text-center py-12 text-muted-foreground">No active orders in progress</p>
              ) : (
                <div className="space-y-3">
                  {ordersInProgress.map((o) => (
                    <div key={o.id} className="p-4 bg-muted/30 rounded-xl flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm">Order {o.order_number}</p>
                        <p className="text-xs text-muted-foreground">
                          Status: {o.status} • Created {new Date(o.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex flex-col md:flex-row gap-2 md:items-center">
                        <div className="w-full md:w-56">
                          <Select
                            value={reassignSelections[o.id] || ''}
                            onValueChange={(value) =>
                              setReassignSelections((prev) => ({ ...prev, [o.id]: value }))
                            }
                          >
                            <SelectTrigger className="h-9">
                              <SelectValue placeholder="Reassign to partner" />
                            </SelectTrigger>
                            <SelectContent>
                              {managedPartners
                                .filter((p) => p.is_active && p.is_approved)
                                .map((p) => (
                                  <SelectItem key={p.id} value={p.id}>
                                    {p.vehicle_type} • {p.vehicle_number}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <AnimatedButton
                          size="sm"
                          variant="secondary"
                          disabled={!reassignSelections[o.id] || orderActionId === o.id}
                          onClick={async () => {
                            if (!reassignSelections[o.id]) return;
                            setOrderActionId(o.id);
                            try {
                              const { data, error } = await supabase.functions.invoke('admin-intervention', {
                                body: {
                                  action: 'reassign_delivery',
                                  orderId: o.id,
                                  newDeliveryPartnerId: reassignSelections[o.id],
                                },
                              });
                              if (error || !data?.success) {
                                toast({ title: 'Failed to reassign order', variant: 'destructive' });
                              } else {
                                toast({ title: 'Order reassigned successfully' });
                                fetchData();
                              }
                            } catch (err) {
                              console.error('Error reassigning order:', err);
                              toast({ title: 'An error occurred', variant: 'destructive' });
                            } finally {
                              setOrderActionId(null);
                            }
                          }}
                        >
                          {orderActionId === o.id ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                              Reassigning...
                            </>
                          ) : (
                            'Reassign'
                          )}
                        </AnimatedButton>
                        <AnimatedButton
                          size="sm"
                          variant="outline"
                          disabled={orderActionId === o.id}
                          onClick={async () => {
                            setOrderActionId(o.id);
                            try {
                              const { data, error } = await supabase.functions.invoke('admin-intervention', {
                                body: {
                                  action: 'force_cancel',
                                  orderId: o.id,
                                },
                              });
                              if (error || !data?.success) {
                                toast({ title: 'Failed to cancel order', variant: 'destructive' });
                              } else {
                                toast({ title: 'Order cancelled successfully' });
                                fetchData();
                              }
                            } catch (err) {
                              console.error('Error cancelling order:', err);
                              toast({ title: 'An error occurred', variant: 'destructive' });
                            } finally {
                              setOrderActionId(null);
                            }
                          }}
                        >
                          {orderActionId === o.id ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                              Cancelling...
                            </>
                          ) : (
                            'Cancel'
                          )}
                        </AnimatedButton>
                        <AnimatedButton
                          size="sm"
                          variant="primary"
                          disabled={orderActionId === o.id}
                          onClick={async () => {
                            setOrderActionId(o.id);
                            try {
                               const { error } = await supabase
                                 .from('orders')
                                 .update({ status: 'delivered', delivered_at: new Date().toISOString() })
                                 .eq('id', o.id);

                               if (error) throw error;
                               toast({ title: 'Order marked as delivered' });
                               fetchData();
                            } catch (err) {
                               console.error('Error updating order:', err);
                               toast({ title: 'Failed to update order', variant: 'destructive' });
                            } finally {
                               setOrderActionId(null);
                            }
                          }}
                        >
                          Mark Delivered
                        </AnimatedButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
            <TabsContent value="errors">
              {errors.length === 0 ? (
                <p className="text-center py-12 text-muted-foreground">No errors in the last 24 hours</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    {errors.map((e) => (
                      <button
                        key={e.error_code}
                        onClick={async () => {
                          setSelectedErrorCode(e.error_code);
                          setSelectedErrorDetails(null);
                          try {
                            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
                            const { data } = await supabase
                              .from('system_errors')
                              .select('*')
                              .eq('error_code', e.error_code)
                              .gte('created_at', twentyFourHoursAgo)
                              .order('created_at', { ascending: false })
                              .limit(20);
                            setSelectedErrorDetails(data || []);
                          } catch (err) {
                            console.error('Error fetching error details:', err);
                            toast({ title: 'Failed to load error details', variant: 'destructive' });
                          }
                        }}
                        className={`w-full text-left p-3 rounded-lg border ${
                          selectedErrorCode === e.error_code ? 'border-primary bg-primary/5' : 'border-border'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm">{e.error_code}</span>
                          <span className="text-xs text-muted-foreground">
                            {e.count} in last 24h
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Last seen {new Date(e.last_seen).toLocaleString()}
                        </p>
                      </button>
                    ))}
                  </div>
                  <div className="space-y-3">
                    {selectedErrorCode && selectedErrorDetails && selectedErrorDetails.length > 0 ? (
                      <>
                        <p className="text-sm font-medium">
                          Recent occurrences of <span className="font-mono">{selectedErrorCode}</span>
                        </p>
                        <div className="space-y-2 max-h-80 overflow-auto">
                          {selectedErrorDetails.map((d) => (
                            <div key={d.id} className="p-3 rounded-lg bg-muted/40 text-xs space-y-1">
                              <p className="text-muted-foreground">
                                {new Date(d.created_at).toLocaleString()}
                              </p>
                              <p className="font-mono break-all">{d.error_message}</p>
                              {d.source && (
                                <p className="text-muted-foreground">
                                  Source: <span className="font-mono">{d.source}</span>
                                </p>
                              )}
                              {d.user_id && (
                                <p className="text-muted-foreground">
                                  User: <span className="font-mono">{d.user_id}</span>
                                </p>
                              )}
                              {d.order_id && (
                                <p className="text-muted-foreground">
                                  Order: <span className="font-mono">{d.order_id}</span>
                                </p>
                              )}
                              {d.context && (
                                <pre className="mt-1 bg-background/60 rounded p-2 overflow-auto max-h-32">
                                  {JSON.stringify(d.context, null, 2)}
                                </pre>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Select an error to view recent occurrences and context.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </GlassCard>
      </div>
    </div>
  );
};

export default AdminDashboard;
