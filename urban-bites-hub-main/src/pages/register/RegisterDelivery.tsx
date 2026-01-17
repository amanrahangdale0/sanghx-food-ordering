import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bike, ArrowRight } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Navbar from '@/components/layout/Navbar';
import { useToast } from '@/hooks/use-toast';

const RegisterDelivery = () => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({ vehicleType: 'bike', vehicleNumber: '' });
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.vehicleNumber) return;
    setLoading(true);
    try {
      await supabase.from('delivery_partners').insert({ user_id: user!.id, vehicle_type: formData.vehicleType, vehicle_number: formData.vehicleNumber.toUpperCase() });
      // Role update is handled server-side by admin approval via admin-approve edge function
      await refreshProfile();
      toast({ title: 'Application submitted!', description: 'Your application is pending admin approval.' });
      navigate('/delivery');
    } catch (err: any) { toast({ title: 'Error', description: err.message, variant: 'destructive' }); }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-12 max-w-2xl mx-auto">
        <GlassCard className="p-8">
          <div className="text-center mb-8"><Bike className="w-16 h-16 mx-auto text-secondary mb-4" /><h1 className="text-2xl font-display font-bold">Become a Delivery Partner</h1></div>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div><Label>Vehicle Type</Label><Input value={formData.vehicleType} onChange={e => setFormData(p => ({ ...p, vehicleType: e.target.value }))} className="mt-2" /></div>
            <div><Label>Vehicle Number</Label><Input value={formData.vehicleNumber} onChange={e => setFormData(p => ({ ...p, vehicleNumber: e.target.value }))} className="mt-2 uppercase" /></div>
            <AnimatedButton type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>Submit<ArrowRight className="w-5 h-5 ml-2" /></AnimatedButton>
          </form>
        </GlassCard>
      </div>
    </div>
  );
};

export default RegisterDelivery;
