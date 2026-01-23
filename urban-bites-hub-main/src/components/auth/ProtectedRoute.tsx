import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /**
   * If true (default), user must have a completed profile to access this route.
   */
  requireProfile?: boolean;
  /**
   * Logical roles allowed for this route.
   *
   * Supported values:
   * - 'customer'
   * - 'restaurant' (covers restaurant_* states)
   * - 'delivery'   (covers delivery_* states)
   * - 'admin'
   */
  allowedRoles?: string[];
  /**
   * If true, admin routes must pass OTP / server-side verification.
   * Defaults to true for extra safety.
   */
  requireAdminVerification?: boolean;
}

const mapAppRoleToLogicalRole = (appRole: string | null): 'customer' | 'restaurant' | 'delivery' | 'admin' | null => {
  if (!appRole) return null;
  if (appRole === 'customer') return 'customer';
  if (appRole === 'admin') return 'admin';
  if (appRole.startsWith('restaurant_')) return 'restaurant';
  if (appRole.startsWith('delivery_')) return 'delivery';
  return null;
};

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireProfile = true,
  allowedRoles,
  requireAdminVerification = true,
}) => {
  const { user, profile, role, loading } = useAuth();
  const location = useLocation();
  const [adminVerified, setAdminVerified] = useState<boolean | null>(null);
  const [verifyingAdmin, setVerifyingAdmin] = useState(false);
  const [needsAdminOtp, setNeedsAdminOtp] = useState(false);

  const logicalRole = mapAppRoleToLogicalRole(role);
  const isAdminRoute = !!allowedRoles?.includes('admin');
  const shouldVerifyAdmin = isAdminRoute && requireAdminVerification;

  useEffect(() => {
    const verifyAdmin = async () => {
      if (!shouldVerifyAdmin || !user) {
        setAdminVerified(null);
        setVerifyingAdmin(false);
        setNeedsAdminOtp(false);
        return;
      }

      setVerifyingAdmin(true);
      try {
        const { data, error } = await supabase.rpc('check_admin_status', {
          p_email: user.email
        });

        if (error) {
          console.error('Admin verification error:', error);
          setAdminVerified(false);
          setNeedsAdminOtp(false);
        } else {
          const payload = data as {
            eligible: boolean;
            verified: boolean;
            allowed: boolean;
            needsOtp: boolean;
          };
          setAdminVerified(payload.verified);
          setNeedsAdminOtp(payload.needsOtp);
        }
      } catch (err) {
        console.error('Admin verification exception:', err);
        setAdminVerified(false);
        setNeedsAdminOtp(false);
      } finally {
        setVerifyingAdmin(false);
      }
    };

    verifyAdmin();
  }, [shouldVerifyAdmin, user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <motion.div
          className="flex flex-col items-center gap-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <motion.div
            className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full"
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
          />
          <p className="text-muted-foreground">Loading...</p>
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (requireProfile && !profile?.is_profile_complete) {
    return <Navigate to="/complete-profile" replace />;
  }

  if (isAdminRoute) {
    // Admin routes are strictly locked to admin logical role
    if (logicalRole !== 'admin') {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <motion.div
            className="flex flex-col items-center gap-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <p className="text-xl font-semibold text-destructive">Admin access denied</p>
            <p className="text-muted-foreground text-center max-w-md">
              Your account does not have admin permissions. If you believe this is an error,
              contact the SANGHX team.
            </p>
          </motion.div>
        </div>
      );
    }

    if (shouldVerifyAdmin && (verifyingAdmin || adminVerified === null)) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <motion.div
            className="flex flex-col items-center gap-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <motion.div
              className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            />
            <p className="text-muted-foreground">Verifying admin access...</p>
          </motion.div>
        </div>
      );
    }

    if (shouldVerifyAdmin && !adminVerified) {
      if (needsAdminOtp) {
        return <Navigate to="/admin/verify" replace />;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <motion.div
            className="flex flex-col items-center gap-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <p className="text-xl font-semibold text-destructive">Admin access denied</p>
            <p className="text-muted-foreground text-center max-w-md">
              Your account is not on the approved admin whitelist. If you believe this is an error,
              contact the SANGHX team.
            </p>
          </motion.div>
        </div>
      );
    }
  } else if (allowedRoles && logicalRole && !allowedRoles.includes(logicalRole)) {
    // User is authenticated but does not have one of the allowed logical roles for this route
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
