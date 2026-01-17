import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Package, AlertCircle, Bike, MapPin, IndianRupee, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import Navbar from '@/components/layout/Navbar';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { NotificationsPanel } from '@/components/ui/notifications';

type DeliveryJob = {
  id: string;
  order_number: string;
  status: string;
  delivery_address: string;
  subtotal: number;
  delivery_fee: number | null;
  total_amount: number;
  placed_at: string;
  restaurant?: {
    name: string | null;
  } | null;
};

const DeliveryDashboard = () => {
  const { role } = useAuth();
  const { toast } = useToast();
  const [jobs, setJobs] = useState<DeliveryJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const isPending = role === 'delivery_pending';
  const isActive = role === 'delivery_active';

  const fetchJobs = async () => {
    if (!isActive) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke<{
        success?: boolean;
        jobs?: DeliveryJob[];
        code?: string;
        message?: string;
      }>('delivery-jobs', {
        body: { action: 'list' },
      });

      if (error) {
        console.error('Failed to load delivery jobs:', error);
        toast({
          title: 'Failed to load jobs',
          description: 'Please try again in a moment.',
          variant: 'destructive',
        });
        return;
      }

      if (data?.success && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
      } else if (data?.code) {
        toast({
          title: 'Unable to load jobs',
          description: data.message ?? 'Please try again later.',
          variant: data.code === 'PARTNER_OFFLINE' ? 'default' : 'destructive',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const handleAccept = async (orderId: string) => {
    setAcceptingId(orderId);
    try {
      const { data, error } = await supabase.functions.invoke<{
        success?: boolean;
        order?: { id: string; order_number: string };
        code?: string;
        message?: string;
      }>('delivery-jobs', {
        body: { action: 'accept', orderId },
      });

      if (error) {
        console.error('Failed to accept order:', error);
        toast({
          title: 'Failed to accept order',
          description: 'Please try again.',
          variant: 'destructive',
        });
        return;
      }

      if (data?.success && data.order) {
        toast({
          title: 'Order accepted',
          description: `You are now assigned to ${data.order.order_number}.`,
        });
        fetchJobs();
        return;
      }

      if (data?.code === 'JOB_ALREADY_TAKEN') {
        toast({
          title: 'Order already taken',
          description: 'Another partner accepted this order first.',
          variant: 'destructive',
        });
        fetchJobs();
        return;
      }

      if (data?.code) {
        toast({
          title: 'Unable to accept order',
          description: data.message ?? 'Please try again later.',
          variant: 'destructive',
        });
      }
    } finally {
      setAcceptingId(null);
    }
  };

  if (isPending) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container py-20">
          <GlassCard className="p-8 text-center max-w-lg mx-auto">
            <div className="w-20 h-20 bg-accent/20 rounded-full flex items-center justify-center mx-auto mb-6"><Clock className="w-10 h-10 text-accent" /></div>
            <h1 className="text-2xl font-display font-bold mb-4">Pending Verification</h1>
            <p className="text-muted-foreground">Your application is under review.</p>
          </GlassCard>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-8 space-y-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <GlassCard className="p-6 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Bike className="w-10 h-10 text-green-500" />
                <div>
                  <p className="font-bold">You're Online</p>
                  <p className="text-sm text-muted-foreground">
                    New delivery jobs will appear here when restaurants accept orders.
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={fetchJobs} disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Refreshing
                  </>
                ) : (
                  'Refresh'
                )}
              </Button>
            </GlassCard>

            {loading && jobs.length === 0 ? (
              <GlassCard className="p-6 flex items-center justify-center">
                <Loader2 className="w-6 h-6 mr-3 animate-spin text-muted-foreground" />
                <span className="text-muted-foreground">Loading available orders...</span>
              </GlassCard>
            ) : jobs.length === 0 ? (
              <GlassCard className="p-6 text-center">
                <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="font-medium">No orders available</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Stay online. You&apos;ll see new jobs here as soon as restaurants accept orders.
                </p>
              </GlassCard>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {jobs.map((job) => (
                  <GlassCard key={job.id} className="p-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Package className="w-5 h-5 text-secondary" />
                        <span className="font-semibold">{job.order_number}</span>
                      </div>
                      <span className="text-xs rounded-full bg-secondary/10 px-2 py-1 text-secondary">
                        {job.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="w-4 h-4" />
                      <span className="truncate">{job.delivery_address}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-1">
                        <IndianRupee className="w-4 h-4" />
                        <span className="font-semibold">
                          {job.total_amount.toFixed(2)}
                        </span>
                        <span className="text-xs text-muted-foreground ml-1">
                          (incl. delivery)
                        </span>
                      </div>
                      {job.restaurant?.name && (
                        <span className="text-xs text-muted-foreground">
                          {job.restaurant.name}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button
                        size="sm"
                        onClick={() => handleAccept(job.id)}
                        disabled={acceptingId === job.id}
                      >
                        {acceptingId === job.id ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Accepting...
                          </>
                        ) : (
                          'Accept Order'
                        )}
                      </Button>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-6">
            <NotificationsPanel title="Delivery Notifications" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default DeliveryDashboard;
