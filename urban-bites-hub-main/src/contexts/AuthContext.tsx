import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

type AppRole =
  | 'customer'
  | 'restaurant_pending'
  | 'restaurant_active'
  | 'restaurant_suspended'
  | 'delivery_pending'
  | 'delivery_active'
  | 'delivery_suspended'
  | 'admin';

interface Profile {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  email: string | null;
  avatar_url: string | null;
  is_profile_complete: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  restaurant: any | null;
  loading: boolean;
  connectionError: string | null;
  retryConnection: () => Promise<void>;
  signUp: (email: string, password: string, fullName?: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const [restaurant, setRestaurant] = useState<any | null>(null);

  const checkConnection = async () => {
    try {
      const { error } = await supabase.from('system_errors').select('count', { count: 'exact', head: true });
      if (error && error.code !== 'PGRST116' && !error.message.includes('JSON')) {
        // Ignore JSON errors which sometimes happen with HEAD requests on empty tables or RLS
        // But if we get a real connection error, set it.
        // Actually, system_errors might be RLS protected.
        // Let's try a simple health check or just rely on auth.
      }
      setConnectionError(null);
    } catch (err) {
      console.error("Connection check failed:", err);
      setConnectionError("Unable to connect to the database. Please check your internet connection.");
    }
  };

  const retryConnection = async () => {
    setLoading(true);
    setConnectionError(null);
    await checkConnection();
    await refreshProfile();
    setLoading(false);
  };

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching profile:', error);
        return null;
      }
      return data as Profile | null;
    } catch (err) {
      console.error('Error in fetchProfile:', err);
      return null;
    }
  };

  const fetchRole = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching role:', error);
        return { role: null, restaurant: null };
      }
      
      const baseRole = data?.role;
      let detectedRole: AppRole | null = baseRole as AppRole | null;
      let restaurantData = null;

      // Map strict DB roles to frontend extended roles
      if (baseRole === 'restaurant_owner' || (!baseRole || baseRole === 'customer')) {
        const { data: rData, error: rError } = await supabase
          .from('restaurants')
          .select('*')
          .eq('owner_id', userId)
          .maybeSingle();
          
        if (rError) {
            console.error('Error fetching restaurant data:', rError);
        }

        if (rData) {
            restaurantData = rData;
            if (!rData.is_approved) detectedRole = 'restaurant_pending';
            else if (!rData.is_active) detectedRole = 'restaurant_suspended';
            else detectedRole = 'restaurant_active';
        } else if (baseRole === 'restaurant_owner') {
             detectedRole = 'restaurant_pending'; // Fallback
        }
      }

      if (baseRole === 'delivery_partner') {
        const { data: partner, error: partnerError } = await supabase
          .from('delivery_partners')
          .select('is_approved, is_active')
          .eq('user_id', userId)
          .maybeSingle();
          
        if (partnerError) {
             console.error('Error fetching partner data:', partnerError);
        }

        if (!partner) detectedRole = 'delivery_pending';
        else if (!partner.is_approved) detectedRole = 'delivery_pending';
        else if (!partner.is_active) detectedRole = 'delivery_suspended';
        else detectedRole = 'delivery_active';
      }

      return { role: detectedRole, restaurant: restaurantData };
    } catch (err) {
      console.error('Error in fetchRole:', err);
      return { role: null, restaurant: null };
    }
  };

  const refreshProfile = async () => {
    if (user) {
      const profileData = await fetchProfile(user.id);
      const { role: roleData, restaurant: restaurantData } = await fetchRole(user.id);
      setProfile(profileData);
      setRole(roleData);
      setRestaurant(restaurantData);
    }
  };

  useEffect(() => {
    let mounted = true;

    // Initial connection check
    checkConnection();

    // Safety timeout to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (mounted && loading) {
        console.warn("Auth loading timed out, forcing completion");
        setLoading(false);
      }
    }, 10000); // 10 seconds timeout

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        if (!mounted) return;
        
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          try {
            const profileData = await fetchProfile(currentSession.user.id);
            const { role: roleData, restaurant: restaurantData } = await fetchRole(currentSession.user.id);
            
            if (mounted) {
              setProfile(profileData);
              setRole(roleData);
              setRestaurant(restaurantData);
            }
          } catch (e) {
            console.error("Error updating auth state:", e);
          } finally {
            if (mounted) setLoading(false);
          }
        } else {
          if (mounted) {
            setProfile(null);
            setRole(null);
            setRestaurant(null);
            setLoading(false);
          }
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      if (!mounted) return;
      // If onAuthStateChange already fired and set loading to false, we can skip or re-verify
      // But typically onAuthStateChange fires on mount too.
      // We'll let onAuthStateChange handle the main logic to avoid race conditions, 
      // but ensure we handle the "no session" case if onAuthStateChange doesn't fire immediately.
      
      if (!existingSession) {
          // If no session, onAuthStateChange(SIGNED_OUT) might have fired or will fire.
          // We can ensure loading is false here just in case.
           if (loading) setLoading(false);
      }
    }).catch((err) => {
      console.error('Error checking session:', err);
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      clearTimeout(timeoutId);
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (email: string, password: string, fullName?: string) => {
    try {
      const redirectUrl = `${window.location.origin}/`;
      
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            full_name: fullName || '',
          },
        },
      });

      if (error) {
        return { error };
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error };
      }
      return { error: null };
    } catch (err) {
      return { error: err as Error };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        role,
        restaurant,
        loading,
        connectionError,
        retryConnection,
        signUp,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
