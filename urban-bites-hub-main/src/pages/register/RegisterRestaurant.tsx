import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Store, MapPin, Phone, FileText, ArrowRight } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import Navbar from '@/components/layout/Navbar';
import { useToast } from '@/hooks/use-toast';

const restaurantSchema = z.object({ name: z.string().min(2).max(100), address: z.string().min(5), phone: z.string().min(10).max(15) });

const RegisterRestaurant = () => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '', address: '', phone: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const result = restaurantSchema.safeParse(formData);
    if (!result.success) { setErrors(Object.fromEntries(result.error.errors.map(e => [e.path[0], e.message]))); setLoading(false); return; }
    try {
      await supabase.from('restaurants').insert({ owner_id: user!.id, name: formData.name, description: formData.description, address: formData.address, phone: formData.phone });
      // Role update is handled server-side by admin approval via admin-approve edge function
      await refreshProfile();
      toast({ title: 'Application submitted!', description: 'Your application is pending admin approval.' });
      navigate('/restaurant/dashboard');
    } catch (err: any) { toast({ title: 'Error', description: err.message, variant: 'destructive' }); }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container py-12 max-w-2xl mx-auto">
        <GlassCard className="p-8">
          <div className="text-center mb-8"><Store className="w-16 h-16 mx-auto text-primary mb-4" /><h1 className="text-2xl font-display font-bold">Partner with Us</h1></div>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div><Label>Restaurant Name</Label><Input name="name" value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} className="mt-2" /></div>
            <div><Label>Address</Label><Textarea name="address" value={formData.address} onChange={e => setFormData(p => ({ ...p, address: e.target.value }))} className="mt-2" /></div>
            <div><Label>Phone</Label><Input name="phone" value={formData.phone} onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))} className="mt-2" /></div>
            <AnimatedButton type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>Submit<ArrowRight className="w-5 h-5 ml-2" /></AnimatedButton>
          </form>
        </GlassCard>
      </div>
    </div>
  );
};

export default RegisterRestaurant;
