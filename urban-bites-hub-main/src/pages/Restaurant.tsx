import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Clock, MapPin, Star, Heart, Plus, Minus, Leaf, Search, ChevronDown, Filter, SlidersHorizontal, ArrowUpDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useCart } from '@/contexts/CartContext';
import CartSheet from '@/components/cart/CartSheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface Restaurant {
  id: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  rating: number;
  total_reviews: number;
  avg_delivery_time: number;
  logo_url: string | null;
  banner_url: string | null;
  min_order_amount: number;
  is_open: boolean;
}

interface MenuCategory {
  id: string;
  name: string;
  sort_order: number;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_veg: boolean;
  is_available: boolean;
  is_featured: boolean;
  category_id: string | null;
  sort_order?: number;
}

const Restaurant = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addItem, getItemQuantity, updateQuantity, items, itemCount, total } = useCart();
  
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLiked, setIsLiked] = useState(false);
  
  // Filters & Sorting
  const [isVegOnly, setIsVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'recommended' | 'price_asc' | 'price_desc'>('recommended');

  useEffect(() => {
    if (!id) return;
    
    const fetchRestaurant = async () => {
      setLoading(true);
      
      // Fetch restaurant
      const { data: restaurantData, error: restaurantError } = await supabase
        .from('restaurants')
        .select('*')
        .eq('id', id)
        .single();
      
      if (restaurantError) {
        console.error('Error fetching restaurant:', restaurantError);
        navigate('/');
        return;
      }
      
      setRestaurant(restaurantData);
      
      // Fetch categories
      const { data: categoriesData } = await supabase
        .from('menu_categories')
        .select('*')
        .eq('restaurant_id', id)
        .order('sort_order');
      
      setCategories(categoriesData || []);
      
      // Fetch menu items
      const { data: menuData } = await supabase
        .from('menu_items')
        .select('*')
        .eq('restaurant_id', id)
        .eq('is_available', true)
        .eq('status', 'approved')
        .order('sort_order');
      
      setMenuItems(menuData || []);
      setLoading(false);
    };
    
    fetchRestaurant();
  }, [id, navigate]);

  const filteredItems = menuItems.filter(item => {
    const matchesCategory = !selectedCategory || item.category_id === selectedCategory;
    const matchesSearch = !searchQuery || 
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesVeg = !isVegOnly || item.is_veg;
    return matchesCategory && matchesSearch && matchesVeg;
  }).sort((a, b) => {
    // Dynamic Sorting Algorithm
    if (sortBy === 'price_asc') return a.price - b.price;
    if (sortBy === 'price_desc') return b.price - a.price;
    
    // Recommended: Featured first, then by sort_order
    if (a.is_featured && !b.is_featured) return -1;
    if (!a.is_featured && b.is_featured) return 1;
    return (a.sort_order || 0) - (b.sort_order || 0);
  });

  const handleAddItem = (item: MenuItem) => {
    if (!restaurant) return;
    addItem({
      menuItemId: item.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      name: item.name,
      price: item.price,
      imageUrl: item.image_url || undefined,
      isVeg: item.is_veg
    });
  };

  const getCartItemId = (menuItemId: string) => {
    return items.find(i => i.menuItemId === menuItemId)?.id;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        {/* Header Skeleton */}
        <Skeleton className="w-full h-64" />
        <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-full max-w-md" />
          <div className="grid gap-4">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-32 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold mb-2">Restaurant not found</h2>
          <Button onClick={() => navigate('/')}>Go Home</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header Image */}
      <div className="relative h-64 md:h-80">
        <img
          src={restaurant.banner_url || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&h=400&fit=crop'}
          alt={restaurant.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" />
        
        {/* Back Button */}
        <motion.button
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => navigate(-1)}
          className="absolute top-4 left-4 p-2.5 rounded-xl bg-background/80 backdrop-blur-md hover:bg-background transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </motion.button>
        
        {/* Like Button */}
        <motion.button
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          onClick={() => setIsLiked(!isLiked)}
          className="absolute top-4 right-4 p-2.5 rounded-xl bg-background/80 backdrop-blur-md hover:bg-background transition-colors"
        >
          <Heart className={`w-5 h-5 ${isLiked ? 'fill-red-500 text-red-500' : ''}`} />
        </motion.button>
      </div>

      {/* Restaurant Info */}
      <div className="max-w-4xl mx-auto px-4 -mt-16 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-6"
        >
          <div className="flex items-start gap-4">
            {/* Logo */}
            {restaurant.logo_url && (
              <img
                src={restaurant.logo_url}
                alt={restaurant.name}
                className="w-16 h-16 rounded-xl object-cover border-2 border-background shadow-lg"
              />
            )}
            
            <div className="flex-1">
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold">{restaurant.name}</h1>
                  <p className="text-muted-foreground mt-1">{restaurant.description}</p>
                </div>
                <div className="flex items-center gap-1 px-3 py-1 rounded-lg bg-green-500/10 text-green-600 shrink-0">
                  <Star className="w-4 h-4 fill-current" />
                  <span className="font-semibold">{restaurant.rating}</span>
                  <span className="text-xs text-muted-foreground">({restaurant.total_reviews})</span>
                </div>
              </div>
              
              <div className="flex flex-wrap items-center gap-4 mt-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  <span>{restaurant.address}, {restaurant.city}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  <span>{restaurant.avg_delivery_time} min</span>
                </div>
              </div>
              
              {restaurant.min_order_amount > 0 && (
                <p className="text-sm text-muted-foreground mt-2">
                  Minimum order: ₹{restaurant.min_order_amount}
                </p>
              )}
            </div>
          </div>
        </motion.div>

        {/* Search & Categories */}
        <div className="mt-6 space-y-4">
          <div className="flex flex-col md:flex-row gap-4">
             {/* Search */}
             <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search menu items..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 rounded-xl bg-muted/50 border border-transparent focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                />
             </div>
             
             {/* Filter & Sort Controls */}
             <div className="flex gap-2">
                <div className="flex items-center gap-2 px-4 py-2 bg-muted/50 rounded-xl border border-border">
                  <Label htmlFor="veg-mode" className="text-sm font-medium cursor-pointer flex items-center gap-2">
                    <Leaf className={`w-4 h-4 ${isVegOnly ? 'text-green-600' : 'text-muted-foreground'}`} />
                    <span className="hidden sm:inline">Veg Only</span>
                  </Label>
                  <Switch id="veg-mode" checked={isVegOnly} onCheckedChange={setIsVegOnly} />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="h-full rounded-xl gap-2">
                       <SlidersHorizontal className="w-4 h-4" />
                       <span className="hidden sm:inline">Sort</span>
                       <ChevronDown className="w-3 h-3 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuLabel>Sort By</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuCheckboxItem checked={sortBy === 'recommended'} onCheckedChange={() => setSortBy('recommended')}>
                       Recommended
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem checked={sortBy === 'price_asc'} onCheckedChange={() => setSortBy('price_asc')}>
                       Price: Low to High
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuCheckboxItem checked={sortBy === 'price_desc'} onCheckedChange={() => setSortBy('price_desc')}>
                       Price: High to Low
                    </DropdownMenuCheckboxItem>
                  </DropdownMenuContent>
                </DropdownMenu>
             </div>
          </div>
          
          {/* Categories */}
          {categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              <motion.button
                onClick={() => setSelectedCategory(null)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                  !selectedCategory
                    ? 'gradient-bg text-primary-foreground shadow-glow'
                    : 'bg-muted hover:border-primary hover:text-primary border border-border'
                }`}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                All
              </motion.button>
              {categories.map(category => (
                <motion.button
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                    selectedCategory === category.id
                      ? 'gradient-bg text-primary-foreground shadow-glow'
                      : 'bg-muted hover:border-primary hover:text-primary border border-border'
                  }`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  {category.name}
                </motion.button>
              ))}
            </div>
          )}
        </div>

        {/* Menu Items */}
        <div className="mt-6 space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredItems.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-12"
              >
                <p className="text-muted-foreground">No items found</p>
              </motion.div>
            ) : (
              filteredItems.map((item, index) => {
                const quantity = getItemQuantity(item.id);
                const cartItemId = getCartItemId(item.id);
                
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="glass-card p-4 flex gap-4"
                  >
                    {/* Item Image */}
                    <div className="relative w-24 h-24 md:w-32 md:h-32 rounded-xl overflow-hidden shrink-0">
                      <img
                        src={item.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&h=200&fit=crop'}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      {item.is_featured && (
                        <div className="absolute top-1 left-1 px-2 py-0.5 rounded-full gradient-bg text-xs font-medium text-primary-foreground">
                          Featured
                        </div>
                      )}
                    </div>
                    
                    {/* Item Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start gap-2">
                        {item.is_veg && (
                          <div className="w-5 h-5 rounded border-2 border-green-500 flex items-center justify-center shrink-0 mt-0.5">
                            <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                          </div>
                        )}
                        <h3 className="font-semibold text-lg">{item.name}</h3>
                      </div>
                      
                      {item.description && (
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      
                      <div className="flex items-center justify-between mt-3">
                        <span className="font-bold text-lg">₹{item.price}</span>
                        
                        {/* Add/Quantity Controls */}
                        {quantity === 0 ? (
                          <motion.button
                            onClick={() => handleAddItem(item)}
                            className="px-6 py-2 rounded-xl border-2 border-primary text-primary font-semibold hover:bg-primary hover:text-primary-foreground transition-all"
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                          >
                            Add
                          </motion.button>
                        ) : (
                          <div className="flex items-center gap-3 px-2 py-1 rounded-xl border-2 border-primary bg-primary/5">
                            <motion.button
                              whileTap={{ scale: 0.9 }}
                              onClick={() => cartItemId && updateQuantity(cartItemId, quantity - 1)}
                              className="w-8 h-8 rounded-lg bg-background flex items-center justify-center hover:bg-muted transition-colors"
                            >
                              <Minus className="w-4 h-4 text-primary" />
                            </motion.button>
                            <span className="w-6 text-center font-bold text-primary">{quantity}</span>
                            <motion.button
                              whileTap={{ scale: 0.9 }}
                              onClick={() => handleAddItem(item)}
                              className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center"
                            >
                              <Plus className="w-4 h-4 text-primary-foreground" />
                            </motion.button>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Floating Cart Button */}
      <AnimatePresence>
        {itemCount > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent"
          >
            <CartSheet
              trigger={
                <motion.button
                  className="w-full max-w-4xl mx-auto flex items-center justify-between px-6 py-4 rounded-2xl gradient-bg text-primary-foreground font-semibold shadow-lg"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center font-bold">
                      {itemCount}
                    </span>
                    <span>View Cart</span>
                  </div>
                  <span>₹{total.toFixed(2)}</span>
                </motion.button>
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Restaurant;
