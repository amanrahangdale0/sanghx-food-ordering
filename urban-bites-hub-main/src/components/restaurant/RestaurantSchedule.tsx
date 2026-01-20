import React, { useState, useEffect } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Save, Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface RestaurantScheduleProps {
  restaurant: any;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const RestaurantSchedule: React.FC<RestaurantScheduleProps> = ({ restaurant }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [schedule, setSchedule] = useState<Record<string, { isOpen: boolean; open: string; close: string }>>(() => {
    return DAYS.reduce((acc, day) => ({
      ...acc,
      [day]: { isOpen: true, open: '09:00', close: '22:00' }
    }), {} as Record<string, { isOpen: boolean; open: string; close: string }>);
  });

  useEffect(() => {
    if (restaurant) {
        const fetchSchedule = async () => {
            const { data, error } = await supabase
                .from('restaurant_operating_hours')
                .select('*')
                .eq('restaurant_id', restaurant.id);
            
            if (data && data.length > 0) {
                const newSchedule = { ...schedule };
                data.forEach((item: any) => {
                    if (DAYS.includes(item.day_of_week)) {
                        newSchedule[item.day_of_week] = {
                            isOpen: item.is_open,
                            open: item.opening_time || '09:00',
                            close: item.closing_time || '22:00'
                        };
                    }
                });
                setSchedule(newSchedule);
            }
        };
        fetchSchedule();
    }
  }, [restaurant]);

  const handleDayChange = (day: string, field: string, value: any) => {
    setSchedule(prev => ({
      ...prev,
      [day]: { ...prev[day], [field]: value }
    }));
  };

  const handleSave = async () => {
    setLoading(true);
    try {
        const updates = DAYS.map(day => ({
            restaurant_id: restaurant.id,
            day_of_week: day,
            is_open: schedule[day].isOpen,
            opening_time: schedule[day].open,
            closing_time: schedule[day].close,
            updated_at: new Date().toISOString()
        }));

        const { error } = await supabase
            .from('restaurant_operating_hours')
            .upsert(updates, { onConflict: 'restaurant_id,day_of_week' });

        if (error) throw error;

        toast({
            title: "Schedule Updated",
            description: "Your operating hours have been saved.",
        });
    } catch (error: any) {
        console.error('Error saving schedule:', error);
        toast({
            title: "Update Failed",
            description: error.message,
            variant: "destructive",
        });
    } finally {
        setLoading(false);
    }
  };

  return (
    <GlassCard className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            Operating Hours
        </h2>
        <Button onClick={handleSave} disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
            Save Schedule
        </Button>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-4 font-medium text-muted-foreground mb-2 px-4">
            <div>Day</div>
            <div>Status</div>
            <div>Opening Time</div>
            <div>Closing Time</div>
        </div>
        
        {DAYS.map(day => (
            <div key={day} className="grid grid-cols-4 gap-4 items-center p-4 rounded-lg bg-muted/30">
                <div className="font-medium">{day}</div>
                <div className="flex items-center space-x-2">
                    <Switch 
                        id={`status-${day}`}
                        checked={schedule[day].isOpen}
                        onCheckedChange={(checked) => handleDayChange(day, 'isOpen', checked)}
                    />
                    <Label htmlFor={`status-${day}`}>{schedule[day].isOpen ? 'Open' : 'Closed'}</Label>
                </div>
                <div>
                    <Input 
                        type="time" 
                        value={schedule[day].open}
                        disabled={!schedule[day].isOpen}
                        onChange={(e) => handleDayChange(day, 'open', e.target.value)}
                        className="w-full"
                    />
                </div>
                <div>
                    <Input 
                        type="time" 
                        value={schedule[day].close}
                        disabled={!schedule[day].isOpen}
                        onChange={(e) => handleDayChange(day, 'close', e.target.value)}
                        className="w-full"
                    />
                </div>
            </div>
        ))}
      </div>
    </GlassCard>
  );
};
