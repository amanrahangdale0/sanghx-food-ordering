import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export const ConnectionStatus = () => {
  const { connectionError, retryConnection, loading } = useAuth();

  if (!connectionError) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md animate-in slide-in-from-bottom-4 fade-in">
      <Alert variant="destructive" className="bg-destructive/95 text-destructive-foreground border-none shadow-lg backdrop-blur-sm">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle className="mb-2">Connection Error</AlertTitle>
        <AlertDescription className="flex flex-col gap-3">
          <p>{connectionError}</p>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={retryConnection}
            disabled={loading}
            className="w-full bg-background/10 hover:bg-background/20 border-white/20 text-white"
          >
            {loading ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Retry Connection
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
};
