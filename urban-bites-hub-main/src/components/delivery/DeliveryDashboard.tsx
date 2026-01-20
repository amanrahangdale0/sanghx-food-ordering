import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, MapPin, Package, Clock, DollarSign, CheckCircle, Navigation } from 'lucide-react';

// Sub-components (defined in same file for now for speed, can split later)
import { DeliveryAvailableOrders } from './DeliveryAvailableOrders';
import { DeliveryActiveOrder } from './DeliveryActiveOrder';
import { DeliveryHistory } from './DeliveryHistory';

export const DeliveryDashboard = () => {
  const { user, role, signOut } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [stats, setStats] = useState({
    todayEarnings: 0,
    todayOrders: 0,
    totalOrders: 0,
    weekEarnings: 0,
    weekOrders: 0
  });

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  useEffect(() => {
    if (partnerProfile) {
      fetchStats();
    }
  }, [partnerProfile]);

  const fetchProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_partners')
        .select('*')
        .eq('user_id', user!.id)
        .single();
      
      if (error) throw error;
      setPartnerProfile(data);
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    if (!partnerProfile?.id) return;

    try {
      const { data: statsData, error } = await supabase
        .rpc('get_delivery_stats', { p_partner_id: partnerProfile.id });

      if (error) throw error;

      if (statsData) {
        setStats({
          todayEarnings: statsData.today_earnings || 0,
          todayOrders: statsData.today_orders || 0,
          totalOrders: statsData.total_orders || 0,
          weekEarnings: statsData.week_earnings || 0,
          weekOrders: statsData.week_orders || 0
        });
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const toggleStatus = async () => {
    if (!partnerProfile) return;
    
    const newStatus = !partnerProfile.is_online;
    try {
      const { error } = await supabase
        .from('delivery_partners')
        .update({ is_online: newStatus })
        .eq('id', partnerProfile.id);

      if (error) throw error;

      setPartnerProfile({ ...partnerProfile, is_online: newStatus });
      toast({
        title: newStatus ? "You are now Online" : "You are now Offline",
        description: newStatus ? "You can now receive orders." : "You will not receive new orders.",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update status.",
        variant: "destructive"
      });
    }
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>;
  }

  if (!partnerProfile?.is_approved) {
    return (
      <div className="container mx-auto p-6 max-w-2xl">
        <GlassCard className="p-8 text-center space-y-4">
          <Clock className="w-16 h-16 mx-auto text-yellow-500" />
          <h2 className="text-2xl font-bold">Account Pending Approval</h2>
          <p className="text-muted-foreground">
            Your delivery partner account is currently under review. 
            We will notify you once your documents have been verified.
          </p>
          <Button onClick={() => signOut()}>Sign Out</Button>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold">Delivery Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.user_metadata?.full_name}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-background/50 p-2 rounded-lg border">
            <span className={`h-3 w-3 rounded-full ${partnerProfile.is_online ? 'bg-green-500' : 'bg-red-500'}`} />
            <span className="text-sm font-medium">{partnerProfile.is_online ? 'Online' : 'Offline'}</span>
            <Button variant="outline" size="sm" onClick={toggleStatus}>
              {partnerProfile.is_online ? 'Go Offline' : 'Go Online'}
            </Button>
          </div>
          <Button variant="ghost" onClick={() => signOut()}>Sign Out</Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <GlassCard className="p-4 flex flex-col justify-between">
          <span className="text-muted-foreground text-sm">Today's Earnings</span>
          <span className="text-2xl font-bold flex items-center">
            <DollarSign className="w-5 h-5 mr-1 text-green-500" />
            {stats.todayEarnings.toFixed(2)}
          </span>
          <span className="text-xs text-muted-foreground">{stats.todayOrders} Orders</span>
        </GlassCard>
        <GlassCard className="p-4 flex flex-col justify-between">
          <span className="text-muted-foreground text-sm">Weekly Earnings</span>
          <span className="text-2xl font-bold flex items-center">
            <DollarSign className="w-5 h-5 mr-1 text-green-500" />
            {stats.weekEarnings.toFixed(2)}
          </span>
          <span className="text-xs text-muted-foreground">{stats.weekOrders} Orders</span>
        </GlassCard>
        <GlassCard className="p-4 flex flex-col justify-between">
          <span className="text-muted-foreground text-sm">Total Orders</span>
          <span className="text-2xl font-bold flex items-center">
            <Package className="w-5 h-5 mr-1 text-blue-500" />
            {stats.totalOrders}
          </span>
          <span className="text-xs text-muted-foreground">Lifetime</span>
        </GlassCard>
         <GlassCard className="p-4 flex flex-col justify-between">
          <span className="text-muted-foreground text-sm">Rating</span>
          <span className="text-lg font-medium flex items-center">
            <CheckCircle className="w-5 h-5 mr-1 text-yellow-500" />
            {partnerProfile.rating || 'N/A'}
          </span>
           <span className="text-xs text-muted-foreground truncate">{partnerProfile.vehicle_type}</span>
        </GlassCard>
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="available" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="available">Available Orders</TabsTrigger>
          <TabsTrigger value="active">Current Delivery</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        
        <TabsContent value="available" className="mt-6">
          <DeliveryAvailableOrders 
            partnerId={partnerProfile.id} 
            isOnline={partnerProfile.is_online} 
            onProfileUpdate={fetchProfile} 
          />
        </TabsContent>
        
        <TabsContent value="active" className="mt-6">
          <DeliveryActiveOrder partnerId={partnerProfile.id} />
        </TabsContent>
        
        <TabsContent value="history" className="mt-6">
          <DeliveryHistory partnerId={partnerProfile.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
};
