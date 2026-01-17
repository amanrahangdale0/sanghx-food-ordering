import React from 'react';
import { motion } from 'framer-motion';
import { Clock, Package, TrendingUp, DollarSign, ChefHat, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { GlassCard } from '@/components/ui/GlassCard';
import Navbar from '@/components/layout/Navbar';
import { NotificationsPanel } from '@/components/ui/notifications';

const RestaurantDashboard = () => {
  const { profile, role } = useAuth();
  const isPending = role === 'restaurant_pending';

  if (isPending) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container py-20">
          <GlassCard className="p-8 text-center max-w-lg mx-auto">
            <div className="w-20 h-20 bg-accent/20 rounded-full flex items-center justify-center mx-auto mb-6"><Clock className="w-10 h-10 text-accent" /></div>
            <h1 className="text-2xl font-display font-bold mb-4">Pending Approval</h1>
            <p className="text-muted-foreground">Your restaurant is under review. We'll notify you once approved.</p>
          </GlassCard>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-8 space-y-6">
        <h1 className="text-3xl font-display font-bold">Restaurant Dashboard</h1>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <GlassCard className="p-6 text-center">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No active orders</p>
            </GlassCard>
          </div>
          <div>
            <NotificationsPanel title="Restaurant Notifications" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RestaurantDashboard;
