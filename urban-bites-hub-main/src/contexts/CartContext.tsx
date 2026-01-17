import React, { createContext, useContext, useState, useCallback } from 'react';

export interface CartItem {
  id: string;
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  isVeg: boolean;
  notes?: string;
}

interface CartContextType {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  addItem: (item: Omit<CartItem, 'id' | 'quantity'>) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  updateNotes: (itemId: string, notes: string) => void;
  clearCart: () => void;
  getItemQuantity: (menuItemId: string) => number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};

const DELIVERY_FEE = 40;

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);

  const addItem = useCallback((item: Omit<CartItem, 'id' | 'quantity'>) => {
    setItems(prev => {
      // Check if adding from different restaurant
      if (restaurantId && restaurantId !== item.restaurantId) {
        // Clear cart and add new item
        setRestaurantId(item.restaurantId);
        setRestaurantName(item.restaurantName);
        return [{
          ...item,
          id: crypto.randomUUID(),
          quantity: 1
        }];
      }

      // Set restaurant if cart is empty
      if (!restaurantId) {
        setRestaurantId(item.restaurantId);
        setRestaurantName(item.restaurantName);
      }

      // Check if item already exists
      const existingIndex = prev.findIndex(i => i.menuItemId === item.menuItemId);
      
      if (existingIndex >= 0) {
        // Increment quantity
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + 1
        };
        return updated;
      }

      // Add new item
      return [...prev, {
        ...item,
        id: crypto.randomUUID(),
        quantity: 1
      }];
    });
  }, [restaurantId]);

  const removeItem = useCallback((itemId: string) => {
    setItems(prev => {
      const updated = prev.filter(i => i.id !== itemId);
      if (updated.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
      }
      return updated;
    });
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemId);
      return;
    }

    setItems(prev => 
      prev.map(item => 
        item.id === itemId ? { ...item, quantity } : item
      )
    );
  }, [removeItem]);

  const updateNotes = useCallback((itemId: string, notes: string) => {
    setItems(prev => 
      prev.map(item => 
        item.id === itemId ? { ...item, notes } : item
      )
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
  }, []);

  const getItemQuantity = useCallback((menuItemId: string) => {
    const item = items.find(i => i.menuItemId === menuItemId);
    return item?.quantity || 0;
  }, [items]);

  const subtotal = items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const deliveryFee = items.length > 0 ? DELIVERY_FEE : 0;
  const total = subtotal + deliveryFee;
  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        restaurantId,
        restaurantName,
        addItem,
        removeItem,
        updateQuantity,
        updateNotes,
        clearCart,
        getItemQuantity,
        subtotal,
        deliveryFee,
        total,
        itemCount
      }}
    >
      {children}
    </CartContext.Provider>
  );
};
