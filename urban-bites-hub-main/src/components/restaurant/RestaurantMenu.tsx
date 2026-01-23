import React, { useState, useEffect } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { Button } from '@/components/ui/button';
import { Plus, Edit, Trash2, Image as ImageIcon, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/components/ui/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { Database } from '@/integrations/supabase/types';

interface RestaurantMenuProps {
  restaurant: Database['public']['Tables']['restaurants']['Row'];
}

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image_url: string | null;
  is_available: boolean;
  status: 'pending' | 'approved' | 'rejected';
  category_id: string;
  menu_categories?: { name: string };
}

interface MenuCategory {
  id: string;
  name: string;
}

export const RestaurantMenu: React.FC<RestaurantMenuProps> = ({ restaurant }) => {
  const { toast } = useToast();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    category_id: 'new',
    new_category_name: '',
    is_available: true,
    image_file: null as File | null
  });

  useEffect(() => {
    if (restaurant) {
      fetchMenu();
      fetchCategories();
    }
  }, [restaurant]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!isDialogOpen) {
        setEditingItem(null);
        setFormData({
            name: '',
            description: '',
            price: '',
            category_id: 'new',
            new_category_name: '',
            is_available: true,
            image_file: null
        });
    }
  }, [isDialogOpen]);

  const fetchMenu = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('menu_items')
        .select(`
          *,
          menu_categories (name)
        `)
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error fetching menu:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('menu_categories')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('name');
      
      if (error) throw error;
      setCategories(data || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFormData({ ...formData, image_file: e.target.files[0] });
    }
  };

  const handleEdit = (item: MenuItem) => {
    setEditingItem(item);
    setFormData({
        name: item.name,
        description: item.description || '',
        price: item.price.toString(),
        category_id: item.category_id || 'new',
        new_category_name: '',
        is_available: item.is_available,
        image_file: null
    });
    setIsDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this item?")) return;
    
    try {
        const { error } = await supabase
            .from('menu_items')
            .delete()
            .eq('id', id);
            
        if (error) throw error;
        
        toast({ title: "Item deleted" });
        fetchMenu();
    } catch (error: any) {
        toast({ 
            title: "Error", 
            description: error.message, 
            variant: "destructive" 
        });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      let categoryId = formData.category_id;

      // 1. Handle Category
      if (categoryId === 'new' && formData.new_category_name) {
        const { data: newCat, error: catError } = await supabase
          .from('menu_categories')
          .insert({
            restaurant_id: restaurant.id,
            name: formData.new_category_name
          })
          .select()
          .single();

        if (catError) throw catError;
        categoryId = newCat.id;
        // Refresh categories
        fetchCategories();
      } else if (categoryId === 'new' && !editingItem) {
        // If creating new item and category is 'new' but no name provided
        throw new Error("Please select a category or enter a new one.");
      } else if (categoryId === 'new' && editingItem) {
          // Keep existing category if editing and 'new' selected (shouldn't happen if logic is correct but safe fallback)
          categoryId = editingItem.category_id;
      }

      // 2. Handle Image Upload
      let imageUrl = editingItem?.image_url || null;
      if (formData.image_file) {
        const fileExt = formData.image_file.name.split('.').pop();
        const fileName = `${restaurant.id}/${Math.random()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('restaurant-images')
          .upload(fileName, formData.image_file);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('restaurant-images')
          .getPublicUrl(fileName);
          
        imageUrl = publicUrl;
      }

      // 3. Insert or Update Menu Item
      const itemData = {
          restaurant_id: restaurant.id,
          category_id: categoryId,
          name: formData.name,
          description: formData.description,
          price: parseFloat(formData.price),
          image_url: imageUrl,
          is_available: formData.is_available
      };

      if (editingItem) {
          const { error: updateError } = await supabase
            .from('menu_items')
            .update(itemData)
            .eq('id', editingItem.id);
            
          if (updateError) throw updateError;
          toast({ title: "Menu item updated" });
      } else {
          const { error: insertError } = await supabase
            .from('menu_items')
            .insert(itemData);
    
          if (insertError) throw insertError;
          toast({ title: "Menu item submitted for approval", description: "An admin will review your item shortly." });
      }

      setIsDialogOpen(false);
      fetchMenu();

    } catch (error: any) {
      console.error('Error saving item:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to save menu item.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold">Menu Management</h2>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Item
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Add Menu Item</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input 
                    id="name" 
                    value={formData.name} 
                    onChange={e => setFormData({...formData, name: e.target.value})} 
                    required 
                />
              </div>
              
              <div className="grid gap-2">
                <Label htmlFor="category">Category</Label>
                <Select 
                    value={formData.category_id} 
                    onValueChange={val => setFormData({...formData, category_id: val})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">+ Create New Category</SelectItem>
                    {categories.map(cat => (
                        <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {formData.category_id === 'new' && (
                    <Input 
                        placeholder="New Category Name" 
                        value={formData.new_category_name}
                        onChange={e => setFormData({...formData, new_category_name: e.target.value})}
                        required
                    />
                )}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="price">Price ($)</Label>
                <Input 
                    id="price" 
                    type="number" 
                    step="0.01" 
                    min="0"
                    value={formData.price} 
                    onChange={e => setFormData({...formData, price: e.target.value})} 
                    required 
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="description">Description</Label>
                <Textarea 
                    id="description" 
                    value={formData.description} 
                    onChange={e => setFormData({...formData, description: e.target.value})} 
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="image">Image</Label>
                <Input 
                    id="image" 
                    type="file" 
                    accept="image/*"
                    onChange={handleFileChange}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch 
                    id="available" 
                    checked={formData.is_available}
                    onCheckedChange={checked => setFormData({...formData, is_available: checked})}
                />
                <Label htmlFor="available">Available for ordering</Label>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={submitting}>
                    {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Item
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
      ) : items.length === 0 ? (
        <GlassCard className="p-6 text-center text-muted-foreground">
          No menu items found. Start by adding items to your menu.
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map(item => (
                <GlassCard key={item.id} className="overflow-hidden flex flex-col">
                    <div className="aspect-video bg-muted relative">
                        {item.image_url ? (
                            <img src={item.image_url} alt={item.name} className="object-cover w-full h-full" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                                <ImageIcon className="w-10 h-10 opacity-20" />
                            </div>
                        )}
                        <div className="absolute top-2 right-2">
                           {item.status === 'pending' && <span className="bg-yellow-500/90 text-white px-2 py-0.5 rounded text-xs font-bold uppercase shadow-sm">Pending</span>}
                           {item.status === 'approved' && <span className="bg-green-500/90 text-white px-2 py-0.5 rounded text-xs font-bold uppercase shadow-sm">Approved</span>}
                           {item.status === 'rejected' && <span className="bg-red-500/90 text-white px-2 py-0.5 rounded text-xs font-bold uppercase shadow-sm">Rejected</span>}
                        </div>
                        {!item.is_available && (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                                <span className="bg-background/80 text-foreground px-3 py-1 rounded-full text-sm font-medium">Unavailable</span>
                            </div>
                        )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <h3 className="font-bold text-lg">{item.name}</h3>
                                <p className="text-xs text-muted-foreground">{item.menu_categories?.name}</p>
                            </div>
                            <span className="font-bold">${item.price.toFixed(2)}</span>
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                            {item.description}
                        </p>
                        <div className="flex justify-end gap-2 pt-2 border-t mt-auto">
                            <Button variant="ghost" size="sm" onClick={() => handleEdit(item)}><Edit className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                    </div>
                </GlassCard>
            ))}
        </div>
      )}
    </div>
  );
};
