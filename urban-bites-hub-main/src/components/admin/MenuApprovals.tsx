import React, { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Check, X, Loader2, AlertCircle } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Badge } from '@/components/ui/badge';

interface PendingMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image_url: string | null;
  restaurant_id: string;
  created_at: string;
  restaurant?: {
    name: string;
  };
}

export const MenuApprovals = () => {
  const [items, setItems] = useState<PendingMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchPendingItems = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('menu_items')
        .select(`
          *,
          restaurant:restaurants(name)
        `)
        .eq('status', 'pending')
        .order('created_at', { ascending: true });

      if (error) throw error;
      
      // Transform data to match interface (handling the join)
      const transformedData = (data || []).map(item => ({
        ...item,
        restaurant: Array.isArray(item.restaurant) ? item.restaurant[0] : item.restaurant
      }));

      setItems(transformedData);
    } catch (error) {
      console.error('Error fetching pending items:', error);
      toast({
        title: "Error",
        description: "Failed to load pending menu items.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingItems();
  }, []);

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    setProcessingId(id);
    try {
      const status = action === 'approve' ? 'approved' : 'rejected';
      
      const { error } = await supabase
        .from('menu_items')
        .update({ status })
        .eq('id', id);

      if (error) throw error;

      toast({
        title: action === 'approve' ? "Item Approved" : "Item Rejected",
        description: `The menu item has been ${status}.`,
        variant: action === 'approve' ? "default" : "destructive"
      });

      // Remove from list locally
      setItems(prev => prev.filter(item => item.id !== id));

    } catch (error: any) {
      console.error(`Error ${action}ing item:`, error);
      toast({
        title: "Action Failed",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return <div className="flex justify-center p-8"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-muted-foreground bg-muted/20 rounded-xl border border-dashed">
        <Check className="w-12 h-12 mb-2 opacity-20" />
        <p>No pending menu items to review.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold flex items-center gap-2">
        <AlertCircle className="w-5 h-5 text-yellow-500" />
        Pending Menu Approvals ({items.length})
      </h3>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <GlassCard key={item.id} className="overflow-hidden flex flex-col">
            <div className="relative aspect-video bg-muted">
              {item.image_url ? (
                <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">
                  No Image
                </div>
              )}
              <div className="absolute top-2 left-2 bg-black/60 text-white px-2 py-1 rounded text-xs backdrop-blur-sm">
                {item.restaurant?.name || 'Unknown Restaurant'}
              </div>
            </div>
            
            <div className="p-4 flex-1 flex flex-col gap-2">
              <div className="flex justify-between items-start">
                <h4 className="font-bold">{item.name}</h4>
                <Badge variant="outline">${item.price}</Badge>
              </div>
              
              <p className="text-sm text-muted-foreground line-clamp-2 flex-1">
                {item.description || 'No description provided.'}
              </p>
              
              <div className="grid grid-cols-2 gap-2 mt-4 pt-4 border-t">
                <Button 
                  variant="outline" 
                  className="w-full border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => handleAction(item.id, 'reject')}
                  disabled={!!processingId}
                >
                  {processingId === item.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <><X className="w-4 h-4 mr-2" /> Reject</>}
                </Button>
                <Button 
                  className="w-full bg-green-600 hover:bg-green-700 text-white"
                  onClick={() => handleAction(item.id, 'approve')}
                  disabled={!!processingId}
                >
                  {processingId === item.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4 mr-2" /> Approve</>}
                </Button>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
