import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { User, Phone, MapPin, Navigation, Building2, ArrowRight, Check } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().min(10, 'Please enter a valid phone number').max(15),
  addressLine: z.string().min(5, 'Please enter your full address'),
  landmark: z.string().optional(),
  city: z.string().min(2, 'Please enter your city'),
  notificationsOptIn: z.boolean().optional(),
});

const CompleteProfile = () => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    gender: '',
    addressLine: '',
    landmark: '',
    city: 'Default City',
    notificationsOptIn: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Progress calculation
  const progress = step === 1 ? 40 : step === 2 ? 70 : 100;

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }
    if (profile?.is_profile_complete) {
      navigate('/');
    }
    // Pre-fill from profile if available
    if (profile) {
      setFormData((prev) => ({
        ...prev,
        fullName: profile.full_name || '',
        phone: profile.phone || '',
        gender: profile.gender || '',
        notificationsOptIn:
          typeof profile.notifications_opt_in === 'boolean'
            ? profile.notifications_opt_in
            : prev.notificationsOptIn,
      }));
    }
  }, [user, profile, navigate]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast({
        title: "Error",
        description: "Geolocation is not supported by your browser",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const data = await response.json();
          
          if (data && data.display_name) {
            setFormData((prev) => ({
              ...prev,
              addressLine: data.display_name,
              city: data.address?.city || data.address?.town || data.address?.village || prev.city,
            }));
            toast({
              title: "Location detected",
              description: "Address updated successfully",
            });
          }
        } catch (error) {
          console.error("Error fetching address:", error);
          toast({
            title: "Error",
            description: "Could not fetch address details",
            variant: "destructive",
          });
        } finally {
          setLoading(false);
        }
      },
      (error) => {
        console.error("Geolocation error:", error);
        setLoading(false);
        toast({
          title: "Location Error",
          description: "Please enable location services to use this feature",
          variant: "destructive",
        });
      }
    );
  };

  const handleNext = () => {
    if (step === 1) {
      const partialResult = z.object({
        fullName: profileSchema.shape.fullName,
        phone: profileSchema.shape.phone,
      }).safeParse(formData);

      if (!partialResult.success) {
        const fieldErrors: Record<string, string> = {};
        partialResult.error.errors.forEach((err) => {
          if (err.path[0]) {
            fieldErrors[err.path[0] as string] = err.message;
          }
        });
        setErrors(fieldErrors);
        return;
      }
      
      if (!formData.gender) {
        setErrors(prev => ({ ...prev, gender: "Please select your gender" }));
        return;
      }
    }
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    const result = profileSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        if (err.path[0]) {
          fieldErrors[err.path[0] as string] = err.message;
        }
      });
      setErrors(fieldErrors);
      setLoading(false);
      return;
    }

    try {
      // Update profile
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: formData.fullName,
          phone: formData.phone,
          gender: formData.gender, // Now supported by migration
          is_profile_complete: true,
        })
        .eq('user_id', user!.id);

      if (profileError) throw profileError;

      // Add or update address (idempotent)
      const { data: existingAddress } = await supabase
        .from('customer_addresses')
        .select('id')
        .eq('user_id', user!.id)
        .eq('is_default', true)
        .maybeSingle();

      if (existingAddress) {
        const { error: addressError } = await supabase
          .from('customer_addresses')
          .update({
            address_line: formData.addressLine,
            landmark: formData.landmark || null,
            city: formData.city,
          })
          .eq('id', existingAddress.id);

        if (addressError) throw addressError;
      } else {
        const { error: addressError } = await supabase
          .from('customer_addresses')
          .insert({
            user_id: user!.id,
            address_line: formData.addressLine,
            landmark: formData.landmark || null,
            city: formData.city,
            is_default: true,
          });

        if (addressError) throw addressError;
      }

      await refreshProfile();

      // Persist notification preference locally for now so we can honor it in the client
      try {
        localStorage.setItem(
          'notifications_opt_in',
          formData.notificationsOptIn ? 'true' : 'false',
        );
      } catch (err) {
        console.warn('Failed to persist notification preference:', err);
      }

      toast({
        title: 'Profile complete! 🎉',
        description: 'You can now start ordering delicious food.',
      });

      navigate('/');
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to save profile. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    { number: 1, title: 'Personal Info', icon: User },
    { number: 2, title: 'Delivery Address', icon: MapPin },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-br from-background via-background to-muted">
        <div className="absolute top-1/4 -left-20 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-accent/10 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-lg relative z-10"
      >
        <GlassCard className="p-8">
          {/* Step indicator */}
          <div className="flex items-center justify-center gap-4 mb-8">
            {steps.map((s, index) => (
              <React.Fragment key={s.number}>
                <div className="flex flex-col items-center gap-2">
                  <motion.div
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                      step >= s.number
                        ? 'gradient-bg text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                    animate={step >= s.number ? { scale: [1, 1.1, 1] } : {}}
                    transition={{ duration: 0.3 }}
                  >
                    {step > s.number ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <s.icon className="w-5 h-5" />
                    )}
                  </motion.div>
                  <span className={`text-xs font-medium ${step >= s.number ? 'text-primary' : 'text-muted-foreground'}`}>
                    {s.title}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <div className={`w-16 h-0.5 mb-6 ${step > s.number ? 'bg-primary' : 'bg-muted'}`} />
                )}
              </React.Fragment>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {step === 1 && (
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-5"
              >
                <div className="text-center mb-6">
                  <h2 className="text-xl font-display font-bold text-foreground">Tell us about yourself</h2>
                  <p className="text-muted-foreground text-sm mt-1">
                    We need some basic info to get you started
                  </p>
                </div>

                <div>
                  <Label htmlFor="fullName" className="text-foreground font-medium">
                    Full Name
                  </Label>
                  <div className="relative mt-2">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="fullName"
                      name="fullName"
                      type="text"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      placeholder="John Doe"
                      className="pl-11 h-12 bg-background/50 border-border/50 focus:border-primary"
                    />
                  </div>
                  {errors.fullName && (
                    <p className="text-destructive text-sm mt-1">{errors.fullName}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="phone" className="text-foreground font-medium">
                    Phone Number
                  </Label>
                  <div className="relative mt-2">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      value={formData.phone}
                      onChange={handleInputChange}
                      placeholder="+91 9876543210"
                      className="pl-11 h-12 bg-background/50 border-border/50 focus:border-primary"
                    />
                  </div>
                  {errors.phone && (
                    <p className="text-destructive text-sm mt-1">{errors.phone}</p>
                  )}
                </div>

                {/* Gender selection */}
                <div>
                  <Label className="text-foreground font-medium">Gender</Label>
                  <div className="mt-2 flex gap-2 flex-wrap">
                    {[
                      { value: 'female', label: 'Female' },
                      { value: 'male', label: 'Male' },
                      { value: 'other', label: 'Other' },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({ ...prev, gender: option.value }));
                          setErrors((prev) => ({ ...prev, gender: '' }));
                        }}
                        className={`px-4 py-2 rounded-full text-sm border transition-colors ${
                          formData.gender === option.value
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background border-border text-muted-foreground hover:border-primary'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  {errors.gender && (
                    <p className="text-destructive text-sm mt-1">{errors.gender}</p>
                  )}
                </div>

                {/* Notification permission */}
                <div className="flex items-start gap-3 p-3 rounded-xl bg-muted/40 border border-border/60">
                  <input
                    id="notificationsOptIn"
                    name="notificationsOptIn"
                    type="checkbox"
                    checked={formData.notificationsOptIn}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        notificationsOptIn: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-border"
                  />
                  <div>
                    <Label htmlFor="notificationsOptIn" className="text-foreground font-medium">
                      Allow order updates & alerts
                    </Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      We’ll send important updates about your orders. You can change this later in your account
                      settings.
                    </p>
                  </div>
                </div>

                <AnimatedButton
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={handleNext}
                >
                  Continue
                  <ArrowRight className="w-5 h-5 ml-2" />
                </AnimatedButton>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-5"
              >
                <div className="text-center mb-6">
                  <h2 className="text-xl font-display font-bold text-foreground">Delivery Address</h2>
                  <p className="text-muted-foreground text-sm mt-1">
                    Where should we deliver your food?
                  </p>
                </div>

                <div>
                  <Label htmlFor="addressLine" className="text-foreground font-medium">
                    Full Address
                  </Label>
                  <div className="relative mt-2">
                    <MapPin className="absolute left-3 top-3 w-5 h-5 text-muted-foreground" />
                    <Textarea
                      id="addressLine"
                      name="addressLine"
                      value={formData.addressLine}
                      onChange={handleInputChange}
                      placeholder="House no., Street, Area..."
                      className="pl-11 min-h-[80px] bg-background/50 border-border/50 focus:border-primary resize-none"
                    />
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button 
                        type="button" 
                        onClick={handleUseLocation}
                        className="text-xs text-primary hover:underline flex items-center gap-1"
                    >
                        <MapPin className="w-3 h-3" />
                        Use Current Location
                    </button>
                  </div>
                  {errors.addressLine && (
                    <p className="text-destructive text-sm mt-1">{errors.addressLine}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="landmark" className="text-foreground font-medium">
                    Landmark (Optional)
                  </Label>
                  <div className="relative mt-2">
                    <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="landmark"
                      name="landmark"
                      type="text"
                      value={formData.landmark}
                      onChange={handleInputChange}
                      placeholder="Near park, opposite mall..."
                      className="pl-11 h-12 bg-background/50 border-border/50 focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="city" className="text-foreground font-medium">
                    City
                  </Label>
                  <div className="relative mt-2">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <Input
                      id="city"
                      name="city"
                      type="text"
                      value={formData.city}
                      onChange={handleInputChange}
                      placeholder="Your city"
                      className="pl-11 h-12 bg-background/50 border-border/50 focus:border-primary"
                    />
                  </div>
                  {errors.city && (
                    <p className="text-destructive text-sm mt-1">{errors.city}</p>
                  )}
                </div>

                <div className="flex gap-3">
                  <AnimatedButton
                    type="button"
                    variant="ghost"
                    size="lg"
                    className="flex-1"
                    onClick={() => setStep(1)}
                  >
                    Back
                  </AnimatedButton>
                  <AnimatedButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="flex-1"
                    disabled={loading}
                  >
                    {loading ? (
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                        className="w-5 h-5 border-2 border-primary-foreground border-t-transparent rounded-full"
                      />
                    ) : (
                      <>
                        Complete
                        <Check className="w-5 h-5 ml-2" />
                      </>
                    )}
                  </AnimatedButton>
                </div>
              </motion.div>
            )}
          </form>
        </GlassCard>
      </motion.div>
    </div>
  );
};

export default CompleteProfile;
