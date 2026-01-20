import React, { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Trash2, Plus, ShieldCheck, Mail } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';

interface AdminUser {
  email: string;
  is_active: boolean;
  created_at: string;
  last_login_at?: string;
}

export const AdminManagement = () => {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [newEmail, setNewEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchAdmins();
  }, []);

  const fetchAdmins = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('admin_whitelist')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setAdmins(data || []);
    } catch (error) {
      console.error('Error fetching admins:', error);
      toast({
        title: "Error",
        description: "Failed to fetch admin list.",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;

    setAdding(true);
    try {
      const { error } = await supabase
        .from('admin_whitelist')
        .insert({ email: newEmail.trim(), is_active: true });

      if (error) {
        if (error.code === '23505') { // Unique violation
          toast({
            title: "Error",
            description: "This email is already in the whitelist.",
            variant: "destructive"
          });
        } else {
          throw error;
        }
      } else {
        toast({
          title: "Success",
          description: "Admin added to whitelist.",
        });
        setNewEmail('');
        fetchAdmins();
      }
    } catch (error) {
      console.error('Error adding admin:', error);
      toast({
        title: "Error",
        description: "Failed to add admin.",
        variant: "destructive"
      });
    } finally {
      setAdding(false);
    }
  };

  const toggleAdminStatus = async (email: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('admin_whitelist')
        .update({ is_active: !currentStatus })
        .eq('email', email);

      if (error) throw error;

      setAdmins(admins.map(admin => 
        admin.email === email ? { ...admin, is_active: !currentStatus } : admin
      ));

      toast({
        title: "Status Updated",
        description: `Admin ${!currentStatus ? 'activated' : 'deactivated'}.`,
      });
    } catch (error) {
      console.error('Error updating admin status:', error);
      toast({
        title: "Error",
        description: "Failed to update status.",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between gap-4 items-end">
        <div>
          <h2 className="text-2xl font-semibold mb-1">Admin Management</h2>
          <p className="text-muted-foreground">Manage who has access to the admin dashboard.</p>
        </div>
        
        <GlassCard className="p-4 w-full md:w-auto">
          <form onSubmit={handleAddAdmin} className="flex gap-2">
            <div className="relative flex-1 md:w-64">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Enter email address" 
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="pl-9"
                type="email"
                required
              />
            </div>
            <Button type="submit" disabled={adding}>
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
              {adding ? 'Adding...' : 'Add Admin'}
            </Button>
          </form>
        </GlassCard>
      </div>

      <GlassCard className="p-0 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Added On</TableHead>
              <TableHead>Last Login</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
                </TableCell>
              </TableRow>
            ) : admins.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No admins found.
                </TableCell>
              </TableRow>
            ) : (
              admins.map((admin) => (
                <TableRow key={admin.email}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      {admin.email}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={admin.is_active ? "default" : "destructive"}>
                      {admin.is_active ? "Active" : "Disabled"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {format(new Date(admin.created_at), 'MMM d, yyyy')}
                  </TableCell>
                  <TableCell>
                    {admin.last_login_at ? format(new Date(admin.last_login_at), 'MMM d, HH:mm') : '-'}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Switch 
                        checked={admin.is_active}
                        onCheckedChange={() => toggleAdminStatus(admin.email, admin.is_active)}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </GlassCard>
    </div>
  );
};
