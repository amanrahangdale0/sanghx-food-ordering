import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, Store, Bike, Package, TrendingUp, ShieldCheck, Clock, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import Navbar from '@/components/layout/Navbar';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { useToast } from '@/hooks/use-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const AdminDashboard = () => {
  const [pendingRestaurants, setPendingRestaurants] = useState<any[]>([]);
  const [pendingPartners, setPendingPartners] = useState<any[]>([]);
  const [ordersInProgress, setOrdersInProgress] = useState<any[]>([]);
  const [managedRestaurants, setManagedRestaurants] = useState<any[]>([]);
  const [managedPartners, setManagedPartners] = useState<any[]>([]);
  const [stats, setStats] = useState({
    totalOrders: 0,
    ordersToday: 0,
    ordersInProgress: 0,
    ordersLast7Days: 0,
    avgDeliveryTimeMinutes: 0,
    activeRestaurants: 0,
    activePartners: 0,
    pendingApprovals: 0,
    errorCountLast24h: 0,
    errorToOrderHealthRatio: 1,
  });
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<any[]>([]);
  const [selectedErrorCode, setSelectedErrorCode] = useState<string | null>(null);
  const [selectedErrorDetails, setSelectedErrorDetails] = useState<any[] | null>(null);
  const [orderActionId, setOrderActionId] = useState<string | null>(null);
  const [reassignSelections, setReassignSelections] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const fetchData = async () => {
    try {
      const { data: restaurants } = await supabase.from('restaurants').select('*').eq('is_approved', false);
      const { data: partners } = await supabase.from('delivery_partners').select('*').eq('is_approved', false);
      const { count: orderCount, error: orderCountError } = await supabase
        .from('metrics_events')
        .select('*', { count: 'exact', head: true })
        .eq('event_type', 'order_created');
      const { count: activeRestaurantCount } = await supabase.from('restaurants').select('*', { count: 'exact', head: true }).eq('is_approved', true);
      const { count: activePartnerCount } = await supabase.from('delivery_partners').select('*', { count: 'exact', head: true }).eq('is_approved', true);

      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const { count: ordersTodayCount, error: ordersTodayError } = await supabase
        .from('metrics_events')
        .select('*', { count: 'exact', head: true })
        .eq('event_type', 'order_created')
        .gte('created_at', startOfToday.toISOString());

      const { count: ordersLast7DaysCount, error: ordersLast7DaysError } = await supabase
        .from('metrics_events')
        .select('*', { count: 'exact', head: true })
        .eq('event_type', 'order_created')
        .gte('created_at', sevenDaysAgo);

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

      const errorCountLast24h = (errorSummary || []).reduce(
        (sum: number, e: any) => sum + (e.count as number),
        0
      );

      const { data: inProgressOrders } = await supabase
        .from('orders')
        .select('id, order_number, status, restaurant_id, delivery_partner_id, created_at')
        .not('status', 'in', '("delivered","cancelled","rejected")')
        .order('created_at', { ascending: false })
        .limit(50);
      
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

      const { data: deliveryMetrics } = await supabase
        .from('metrics_events')
        .select('value_numeric')
        .eq('event_type', 'order_delivered')
        .gte('created_at', sevenDaysAgo)
        .not('value_numeric', 'is', null)
        .limit(500);

      if (orderCountError) {
        console.error('Error fetching total order metrics:', orderCountError);
      }
      if (ordersTodayError) {
        console.error('Error fetching today order metrics:', ordersTodayError);
      }
      if (ordersLast7DaysError) {
        console.error('Error fetching last 7 days order metrics:', ordersLast7DaysError);
      }

      let totalOrders = orderCount ?? null;
      let ordersTodayValue = ordersTodayCount ?? null;
      let ordersLast7DaysValue = ordersLast7DaysCount ?? null;

      if (orderCountError || totalOrders === null) {
        try {
          const { count, error } = await supabase
            .from('orders')
            .select('*', { count: 'exact', head: true });
          if (!error && count !== null) {
            totalOrders = count;
          }
        } catch (fallbackError) {
          console.error('Fallback orders total error:', fallbackError);
        }
      }

      if (ordersTodayError || ordersTodayValue === null) {
        try {
          const { count, error } = await supabase
            .from('orders')
            .select('*', { count: 'exact', head: true })
            .gte('created_at', startOfToday.toISOString());
          if (!error && count !== null) {
            ordersTodayValue = count;
          }
        } catch (fallbackError) {
          console.error('Fallback orders today error:', fallbackError);
        }
      }

      if (ordersLast7DaysError || ordersLast7DaysValue === null) {
        try {
          const { count, error } = await supabase
            .from('orders')
            .select('*', { count: 'exact', head: true })
            .gte('created_at', sevenDaysAgo);
          if (!error && count !== null) {
            ordersLast7DaysValue = count;
          }
        } catch (fallbackError) {
          console.error('Fallback orders last 7 days error:', fallbackError);
        }
      }

      let avgDeliveryTimeMinutes = 0;
      if (deliveryMetrics && deliveryMetrics.length > 0) {
        const durations = (deliveryMetrics
          .map((m) => (typeof m.value_numeric === 'number' ? m.value_numeric : Number(m.value_numeric)))
          .filter((v) => !Number.isNaN(v)) as number[]);

        if (durations.length > 0) {
          const total = durations.reduce((sum, v) => sum + v, 0);
          avgDeliveryTimeMinutes = Math.round((total / durations.length) * 10) / 10;
        }
      }

      const ordersForHealthRatio = ordersLast7DaysValue || totalOrders || 1;
      const errorToOrderHealthRatio = Math.max(
        0,
        1 - errorCountLast24h / Math.max(ordersForHealthRatio, 1)
      );

      setPendingRestaurants(restaurants || []);
      setPendingPartners(partners || []);
      setOrdersInProgress(inProgressOrders || []);
      setManagedRestaurants(restaurantsManaged || []);
      setManagedPartners(partnersManaged || []);
      setStats({
        totalOrders: totalOrders || 0,
        ordersToday: ordersTodayValue || 0,
        ordersInProgress: ordersInProgressCount || 0,
        ordersLast7Days: ordersLast7DaysValue || 0,
        avgDeliveryTimeMinutes,
        activeRestaurants: activeRestaurantCount || 0,
        activePartners: activePartnerCount || 0,
        pendingApprovals: (restaurants?.length || 0) + (partners?.length || 0),
        errorCountLast24h,
        errorToOrderHealthRatio,
      });
      setErrors(errorSummary || []);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Server-side admin approval via edge function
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

      if (error) {
        console.error('Approval error:', error);
        toast({ title: 'Failed to approve restaurant', variant: 'destructive' });
        return;
      }

      toast({ title: 'Restaurant approved!' });
      fetchData();
    } catch (err) {
      console.error('Error approving restaurant:', err);
      toast({ title: 'An error occurred', variant: 'destructive' });
    } finally {
      setProcessingId(null);
    }
  };

  // Server-side admin approval via edge function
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

      if (error) {
        console.error('Approval error:', error);
        toast({ title: 'Failed to approve delivery partner', variant: 'destructive' });
        return;
      }

      toast({ title: 'Delivery partner approved!' });
      fetchData();
    } catch (err) {
      console.error('Error approving partner:', err);
      toast({ title: 'An error occurred', variant: 'destructive' });
    } finally {
      setProcessingId(null);
    }
  };

  const statCards = [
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
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="w-8 h-8 text-primary" />
            <h1 className="text-3xl font-display font-bold text-foreground">Admin Dashboard</h1>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">
          <div className="grid grid-cols-2 gap-4 lg:col-span-3">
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
        </div>

        <GlassCard className="p-6">
          <Tabs defaultValue="restaurants">
            <TabsList className="mb-6">
              <TabsTrigger value="restaurants">Restaurants ({pendingRestaurants.length})</TabsTrigger>
              <TabsTrigger value="partners">Partners ({pendingPartners.length})</TabsTrigger>
              <TabsTrigger value="orders">Orders ({ordersInProgress.length})</TabsTrigger>
              <TabsTrigger value="errors">Errors ({errors.length})</TabsTrigger>
            </TabsList>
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
                            'Force Cancel'
                          )}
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
