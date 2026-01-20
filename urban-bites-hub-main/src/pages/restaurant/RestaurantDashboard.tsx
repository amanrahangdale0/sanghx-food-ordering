import React, { useEffect, useState } from 'react';
import { Clock, Settings, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import Navbar from '@/components/layout/Navbar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RestaurantOverview } from '@/components/restaurant/RestaurantOverview';
import { RestaurantOrders } from '@/components/restaurant/RestaurantOrders';
import { RestaurantMenu } from '@/components/restaurant/RestaurantMenu';
import { RestaurantSchedule } from '@/components/restaurant/RestaurantSchedule';
import { RestaurantSettings } from '@/components/restaurant/RestaurantSettings';
import { Button } from '@/components/ui/button';

const RestaurantDashboard = () => {
  const { role, restaurant } = useAuth();
  const isPending = role === 'restaurant_pending';
  const isSuspended = role === 'restaurant_suspended';
  
  const [readiness, setReadiness] = useState({
      profile: false,
      documents: false,
      bank: false,
      menu: false
  });

  useEffect(() => {
      if (isPending && restaurant) {
          const checkReadiness = async () => {
              // 1. Profile
              const profileReady = !!(restaurant.name && restaurant.address && restaurant.phone && restaurant.description);
              
              // 2. Documents (Check fssai_license_url)
              // Note: fssai_license_url might not be in the type definition yet if not generated
              const docsReady = !!(restaurant as any).fssai_license_url;

              // 3. Bank Details
              const { data: bankData } = await supabase
                  .from('restaurant_bank_details')
                  .select('account_number')
                  .eq('restaurant_id', restaurant.id)
                  .maybeSingle();
              const bankReady = !!bankData;

              // 4. Menu Items
              const { count } = await supabase
                  .from('menu_items')
                  .select('*', { count: 'exact', head: true })
                  .eq('restaurant_id', restaurant.id);
              const menuReady = (count || 0) > 0;

              setReadiness({
                  profile: profileReady,
                  documents: docsReady,
                  bank: bankReady,
                  menu: menuReady
              });
          };
          checkReadiness();
      }
  }, [isPending, restaurant]);

  if (isSuspended) {
     return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container py-20">
          <GlassCard className="p-8 text-center max-w-lg mx-auto border-destructive/50">
            <h1 className="text-2xl font-display font-bold mb-4 text-destructive">Account Suspended</h1>
            <p className="text-muted-foreground">Your restaurant account has been suspended. Please contact support.</p>
          </GlassCard>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-display font-bold">Restaurant Dashboard</h1>
          {isPending && (
             <div className="flex items-center gap-2 px-4 py-2 bg-yellow-500/10 text-yellow-600 rounded-lg border border-yellow-500/20">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">Pending Approval</span>
             </div>
          )}
        </div>
        
        {isPending && (
            <GlassCard className="p-6 border-l-4 border-l-yellow-500 bg-yellow-500/5 mb-6">
                <div className="flex flex-col md:flex-row gap-6">
                    <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="w-5 h-5 text-yellow-600" />
                            <h3 className="font-semibold text-yellow-700 text-lg">Application Under Review</h3>
                        </div>
                        <p className="text-sm text-yellow-600/90 mb-4">
                            Your restaurant is currently awaiting approval. Please ensure you have completed all the following steps to speed up the process.
                        </p>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="flex items-center gap-2 text-sm">
                                {readiness.profile ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-500" />}
                                <span className={readiness.profile ? "text-green-700" : "text-muted-foreground"}>Complete Profile</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                                {readiness.documents ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-500" />}
                                <span className={readiness.documents ? "text-green-700" : "text-muted-foreground"}>Upload Documents (Settings)</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                                {readiness.bank ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-500" />}
                                <span className={readiness.bank ? "text-green-700" : "text-muted-foreground"}>Add Bank Details (Settings)</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                                {readiness.menu ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-500" />}
                                <span className={readiness.menu ? "text-green-700" : "text-muted-foreground"}>Add Menu Items</span>
                            </div>
                        </div>
                    </div>
                </div>
            </GlassCard>
        )}
        
        <Tabs defaultValue={isPending ? "settings" : "overview"} className="w-full">
          <TabsList className="grid w-full grid-cols-5 lg:w-[500px]">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="orders" disabled={isPending}>Orders</TabsTrigger>
            <TabsTrigger value="menu">Menu</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="settings"><Settings className="w-4 h-4" /></TabsTrigger>
          </TabsList>
          
          <div className="mt-6">
            <TabsContent value="overview">
              <RestaurantOverview restaurant={restaurant} />
            </TabsContent>
            <TabsContent value="orders">
              <RestaurantOrders restaurant={restaurant} />
            </TabsContent>
            <TabsContent value="menu">
              <RestaurantMenu restaurant={restaurant} />
            </TabsContent>
            <TabsContent value="schedule">
              <RestaurantSchedule restaurant={restaurant} />
            </TabsContent>
             <TabsContent value="settings">
              <RestaurantSettings restaurant={restaurant} />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
};

export default RestaurantDashboard;
