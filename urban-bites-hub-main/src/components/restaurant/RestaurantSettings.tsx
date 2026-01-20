import React, { useState, useEffect } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Upload, Save, Building, FileText, CreditCard } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface RestaurantSettingsProps {
  restaurant: any;
}

export const RestaurantSettings: React.FC<RestaurantSettingsProps> = ({ restaurant }) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    address: '',
    phone: '',
    min_order_amount: 0,
    avg_delivery_time: 30,
  });
  const [bankDetails, setBankDetails] = useState({
    account_number: '',
    ifsc_code: '',
    account_holder_name: '',
    bank_name: ''
  });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (restaurant) {
      setFormData({
        name: restaurant.name || '',
        description: restaurant.description || '',
        address: restaurant.address || '',
        phone: restaurant.phone || '',
        min_order_amount: restaurant.min_order_amount || 0,
        avg_delivery_time: restaurant.avg_delivery_time || 30,
      });
      // Load bank details
      const fetchBankDetails = async () => {
        const { data, error } = await supabase
          .from('restaurant_bank_details')
          .select('*')
          .eq('restaurant_id', restaurant.id)
          .single();
        
        if (data) {
          setBankDetails({
            account_number: data.account_number,
            ifsc_code: data.ifsc_code,
            account_holder_name: data.account_holder_name,
            bank_name: data.bank_name
          });
        }
      };
      fetchBankDetails();
    }
  }, [restaurant]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleBankChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setBankDetails(prev => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = async () => {
    if (!restaurant) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('restaurants')
        .update(formData)
        .eq('id', restaurant.id);

      if (error) throw error;

      toast({
        title: "Profile Updated",
        description: "Your restaurant details have been saved.",
      });
    } catch (error: any) {
      console.error('Error updating profile:', error);
      toast({
        title: "Update Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBankDetails = async () => {
    if (!restaurant) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('restaurant_bank_details')
        .upsert({
          restaurant_id: restaurant.id,
          ...bankDetails,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;

      toast({
        title: "Bank Details Saved",
        description: "Your bank information has been securely stored.",
      });
    } catch (error: any) {
      console.error('Error saving bank details:', error);
      toast({
        title: "Save Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: string) => {
    if (!e.target.files || e.target.files.length === 0 || !restaurant) return;
    
    const file = e.target.files[0];
    const fileExt = file.name.split('.').pop();
    const fileName = `${restaurant.id}/${field}_${Date.now()}.${fileExt}`;
    setUploading(true);

    try {
      const { error: uploadError } = await supabase.storage
        .from('restaurant-documents') // Assuming a bucket exists or we use restaurant-images
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('restaurant-documents')
        .getPublicUrl(fileName);

      // Update the URL in the database
      const updateData = field === 'fssai' ? { fssai_license_url: publicUrl } : {}; // Add more mappings as needed
      
      if (Object.keys(updateData).length > 0) {
        const { error: dbError } = await supabase
            .from('restaurants')
            .update(updateData)
            .eq('id', restaurant.id);
        
        if (dbError) throw dbError;
      }

      toast({
        title: "Document Uploaded",
        description: "File uploaded successfully.",
      });
    } catch (error: any) {
      console.error('Error uploading document:', error);
      toast({
        title: "Upload Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="profile"><Building className="w-4 h-4 mr-2" /> Profile</TabsTrigger>
          <TabsTrigger value="documents"><FileText className="w-4 h-4 mr-2" /> Documents</TabsTrigger>
          <TabsTrigger value="banking"><CreditCard className="w-4 h-4 mr-2" /> Bank Details</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <GlassCard className="p-6 space-y-4">
            <h3 className="text-lg font-semibold">Restaurant Information</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Restaurant Name</Label>
                <Input id="name" name="name" value={formData.name} onChange={handleInputChange} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input id="phone" name="phone" value={formData.phone} onChange={handleInputChange} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="address">Address</Label>
                <Textarea id="address" name="address" value={formData.address} onChange={handleInputChange} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="description">Description</Label>
                <Textarea id="description" name="description" value={formData.description} onChange={handleInputChange} />
              </div>
               <div className="space-y-2">
                <Label htmlFor="min_order_amount">Min Order Amount ($)</Label>
                <Input type="number" id="min_order_amount" name="min_order_amount" value={formData.min_order_amount} onChange={handleInputChange} />
              </div>
               <div className="space-y-2">
                <Label htmlFor="avg_delivery_time">Avg Prep Time (mins)</Label>
                <Input type="number" id="avg_delivery_time" name="avg_delivery_time" value={formData.avg_delivery_time} onChange={handleInputChange} />
              </div>
            </div>
            <div className="flex justify-end pt-4">
              <Button onClick={handleSaveProfile} disabled={loading}>
                {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </GlassCard>
        </TabsContent>

        <TabsContent value="documents">
          <GlassCard className="p-6 space-y-6">
            <h3 className="text-lg font-semibold">Legal Documents</h3>
            
            <div className="space-y-4">
              <div className="border rounded-lg p-4 flex items-center justify-between">
                <div>
                  <h4 className="font-medium">FSSAI License</h4>
                  <p className="text-sm text-muted-foreground">Upload your valid food license</p>
                </div>
                <div className="flex items-center gap-2">
                  {restaurant?.fssai_license_url && (
                    <Button variant="outline" size="sm" asChild>
                      <a href={restaurant.fssai_license_url} target="_blank" rel="noopener noreferrer">View</a>
                    </Button>
                  )}
                  <div className="relative">
                    <input
                        type="file"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        onChange={(e) => handleFileUpload(e, 'fssai')}
                        disabled={uploading}
                    />
                    <Button variant="secondary" size="sm" disabled={uploading}>
                        <Upload className="w-4 h-4 mr-2" /> {uploading ? 'Uploading...' : 'Upload'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </GlassCard>
        </TabsContent>

        <TabsContent value="banking">
          <GlassCard className="p-6 space-y-4">
            <h3 className="text-lg font-semibold">Bank Account Details</h3>
            <p className="text-sm text-muted-foreground mb-4">
                These details will be used for your payouts. Please ensure they are correct.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="account_holder_name">Account Holder Name</Label>
                <Input 
                    id="account_holder_name" 
                    name="account_holder_name" 
                    value={bankDetails.account_holder_name} 
                    onChange={handleBankChange} 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bank_name">Bank Name</Label>
                <Input 
                    id="bank_name" 
                    name="bank_name" 
                    value={bankDetails.bank_name} 
                    onChange={handleBankChange} 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="account_number">Account Number</Label>
                <Input 
                    id="account_number" 
                    name="account_number" 
                    value={bankDetails.account_number} 
                    onChange={handleBankChange} 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ifsc_code">IFSC Code / Routing Number</Label>
                <Input 
                    id="ifsc_code" 
                    name="ifsc_code" 
                    value={bankDetails.ifsc_code} 
                    onChange={handleBankChange} 
                />
              </div>
            </div>
             <div className="flex justify-end pt-4">
              <Button onClick={handleSaveBankDetails} disabled={loading}>
                {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                <Save className="w-4 h-4 mr-2" /> Save Bank Details
              </Button>
            </div>
          </GlassCard>
        </TabsContent>
      </Tabs>
    </div>
  );
};
