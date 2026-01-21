import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';

const AuthCallback = () => {
  const navigate = useNavigate();

  useEffect(() => {
    // Handle the hash fragment from the URL
    const handleCallback = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Error during auth callback:', error);
          navigate('/auth?error=callback_failed');
          return;
        }

        if (session) {
          // Successfully authenticated
          navigate('/');
        } else {
          // No session found, redirect to login
          navigate('/auth');
        }
      } catch (e) {
        console.error('Exception during auth callback:', e);
        navigate('/auth?error=unknown');
      }
    };

    handleCallback();
  }, [navigate]);

  return (
    <div className="flex h-screen w-full items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground">Verifying authentication...</p>
      </div>
    </div>
  );
};

export default AuthCallback;
