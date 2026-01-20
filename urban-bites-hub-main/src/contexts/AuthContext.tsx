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

  const [restaurant, setRestaurant] = useState<any | null>(null);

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
        return null;
      }
      
      const baseRole = data?.role;

      // Map strict DB roles to frontend extended roles
      if (baseRole === 'restaurant_owner') {
        const { data: restaurantData, error: restaurantError } = await supabase
          .from('restaurants')
          .select('*')
          .eq('owner_id', userId)
          .maybeSingle();
          
        if (restaurantError) {
            console.error('Error fetching restaurant data:', restaurantError);
        }

        if (restaurantData) {
            setRestaurant(restaurantData);
            if (!restaurantData.is_approved) return 'restaurant_pending';
            if (!restaurantData.is_active) return 'restaurant_suspended';
            return 'restaurant_active';
        }
        return 'restaurant_pending'; // Default fallback
      }

      // Check if user has a restaurant but role wasn't updated yet (Auto-detect)
      if (!baseRole || baseRole === 'customer') {
          const { data: restaurantData, error: restaurantError } = await supabase
          .from('restaurants')
          .select('*')
          .eq('owner_id', userId)
          .maybeSingle();

          if (restaurantData) {
            setRestaurant(restaurantData);
            if (!restaurantData.is_approved) return 'restaurant_pending';
            if (!restaurantData.is_active) return 'restaurant_suspended';
            return 'restaurant_active';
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

        if (!partner) return 'delivery_pending';
        if (!partner.is_approved) return 'delivery_pending';
        if (!partner.is_active) return 'delivery_suspended';
        return 'delivery_active';
      }

      return baseRole as AppRole | null;
    } catch (err) {
      console.error('Error in fetchRole:', err);
      return null;
    }
  };

  const refreshProfile = async () => {
    if (user) {
      const profileData = await fetchProfile(user.id);
      const roleData = await fetchRole(user.id);
      setProfile(profileData);
      setRole(roleData);
    }
  };

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, currentSession) => {
        setSession(currentSession);
        setUser(currentSession?.user ?? null);

        if (currentSession?.user) {
          try {
            const profileData = await fetchProfile(currentSession.user.id);
            const roleData = await fetchRole(currentSession.user.id);
            setProfile(profileData);
            setRole(roleData);
          } catch (e) {
            console.error("Error updating auth state:", e);
          } finally {
            setLoading(false);
          }
        } else {
          setProfile(null);
          setRole(null);
          setLoading(false);
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(async ({ data: { session: existingSession } }) => {
      setSession(existingSession);
      setUser(existingSession?.user ?? null);

      if (existingSession?.user) {
        try {
          const profileData = await fetchProfile(existingSession.user.id);
          const roleData = await fetchRole(existingSession.user.id);
          setProfile(profileData);
          setRole(roleData);
        } catch (e) {
           console.error("Error initializing session:", e);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    }).catch((err) => {
      console.error('Error checking session:', err);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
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
