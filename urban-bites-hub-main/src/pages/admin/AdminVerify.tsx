import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, KeyRound, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';

const AdminVerify = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [hasSentOnce, setHasSentOnce] = useState(false);

  useEffect(() => {
    const start = async () => {
      if (!user) return;
      
      const lastSent = sessionStorage.getItem(`admin_otp_sent_${user.email}`);
      console.log('AdminVerify: Checking existing OTP session', { lastSent });
      if (lastSent) {
          setHasSentOnce(true);
      }

      const now = Date.now();
      
      if (lastSent && (now - parseInt(lastSent)) < 60000) {
          // Already sent recently
          const remaining = Math.ceil((60000 - (now - parseInt(lastSent))) / 1000);
          setResendCooldown(remaining);
          return;
      }
      
      await handleSendCode();
    };

    start();
  }, [user]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const handleSendCode = async () => {
    if (!user || sending) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-verify', {
        body: {
          action: 'start',
        },
      });

      if (error) {
        console.error('Admin OTP send error:', error);
        toast({
          title: 'Unable to send code',
          description: 'Please try again in a moment.',
          variant: 'destructive',
        });
        return;
      }

      const payload = data as {
        code?: string;
        message?: string;
      } | null;

      toast({
        title: 'Verification code sent',
        description: payload?.message ?? 'Check your admin email for the verification code.',
      });
      
      sessionStorage.setItem(`admin_otp_sent_${user.email}`, Date.now().toString());
      setResendCooldown(60);
      setHasSentOnce(true);
    } catch (err) {
      console.error('Admin OTP send exception:', err);
      toast({
        title: 'Unable to send code',
        description: 'Please try again in a moment.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || verifying) return;
    setVerifying(true);
    try {
      const { data, error } = await supabase.rpc('verify_admin_otp', {
        p_email: user.email,
        p_code: code.trim()
      });

      if (error) {
        console.error('Admin OTP verify error:', error);
        toast({
          title: 'Verification failed',
          description: 'Please check your code and try again.',
          variant: 'destructive',
        });
        return;
      }

      const payload = data as {
        success: boolean;
        verified: boolean;
        message?: string;
      };

      if (payload.success && payload.verified) {
        toast({
          title: 'Admin access verified',
          description: 'You can now access the admin dashboard.',
        });
        navigate('/admin', { replace: true });
      } else {
        toast({
          title: 'Verification failed',
          description: payload.message || 'Invalid or expired verification code.',
          variant: 'destructive',
        });
      }
    } catch (err) {
      console.error('Admin OTP verify exception:', err);
      toast({
        title: 'Verification failed',
        description: 'Please try again in a moment.',
        variant: 'destructive',
      });
    } finally {
      setVerifying(false);
    }
  };

  const canResend = !sending && resendCooldown === 0;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <GlassCard className="p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-semibold text-foreground">Admin verification</h1>
              <p className="text-sm text-muted-foreground">
                Enter the one-time code sent to your admin email to continue.
              </p>
            </div>
          </div>

          <div className="mb-4">
            <p className="text-xs text-muted-foreground">
              Signed in as{' '}
              <span className="font-mono text-foreground">
                {user?.email ?? 'unknown'}
              </span>
            </p>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">Verification code</Label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={8}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="pl-10 tracking-[0.4em] text-center text-lg font-mono"
                  placeholder="••••••"
                  autoComplete="one-time-code"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Codes expire after a short time. For your security, do not share this code with anyone.
              </p>
            </div>

            <AnimatedButton
              type="submit"
              variant="primary"
              className="w-full"
              disabled={verifying || !code.trim()}
            >
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Verifying
                </>
              ) : (
                'Verify and continue'
              )}
            </AnimatedButton>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {hasSentOnce
                  ? 'Did not receive a code?'
                  : 'A code will be sent to your admin email.'}
              </span>
              <button
                type="button"
                onClick={handleSendCode}
                disabled={!canResend}
                className={`text-xs font-medium ${
                  canResend ? 'text-primary hover:underline' : 'text-muted-foreground'
                }`}
              >
                {canResend
                  ? hasSentOnce
                    ? 'Resend code'
                    : 'Send code'
                  : `Resend in ${resendCooldown}s`}
              </button>
            </div>
          </form>
        </GlassCard>
      </motion.div>
    </div>
  );
};

export default AdminVerify;

