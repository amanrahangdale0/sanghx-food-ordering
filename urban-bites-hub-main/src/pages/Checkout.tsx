import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, MapPin, Phone, FileText, CreditCard, Banknote, Check, Loader2, Leaf } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';

interface Address {
  id: string;
  address_line: string;
  city: string;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
}

const Checkout = () => {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { items, restaurantId, restaurantName, subtotal, deliveryFee, total, clearCart, checkAvailability } = useCart();
  
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<string | null>(null);
  const [customerNotes, setCustomerNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'manual'>('cod');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    checkAvailability().then(result => {
      if (result.success && result.removedItems.length > 0) {
         toast.warning(`Some items were removed because they are no longer available: ${result.removedItems.join(', ')}`);
      }
    });
  }, [checkAvailability]);

  useEffect(() => {
    if (!user) {
      navigate('/auth?redirect=/checkout');
      return;
    }
    
    if (items.length === 0) {
      navigate('/');
      return;
    }
    
    const fetchAddresses = async () => {
      const { data, error } = await supabase
        .from('customer_addresses')
        .select('*')
        .eq('user_id', user.id);
      
      if (error) {
        console.error('Error fetching addresses:', error);
      } else {
        setAddresses(data || []);
        const defaultAddr = data?.find(a => a.is_default);
        if (defaultAddr) {
          setSelectedAddress(defaultAddr.id);
        } else if (data && data.length > 0) {
          setSelectedAddress(data[0].id);
        }
      }
      setLoading(false);
    };
    
    fetchAddresses();
  }, [user, items.length, navigate]);

  const handlePlaceOrder = async () => {
    if (!selectedAddress) {
      toast.error('Please select a delivery address');
      return;
    }
    
    if (!restaurantId || !user || !profile) {
      toast.error('Something went wrong. Please try again.');
      return;
    }
    
    if (placing) return;
    setPlacing(true);
    
    // Final availability check before placing order
    const availability = await checkAvailability();
    if (!availability.success || availability.removedItems.length > 0) {
      toast.error(`Order cannot be placed. Some items are no longer available: ${availability.removedItems.join(', ')}`);
      setPlacing(false);
      return;
    }
    
    try {
      const idempotencyKey = crypto.randomUUID();

      const { data, error } = await supabase.functions.invoke('create-order', {
        body: {
          restaurantId: restaurantId,
          items: items.map(item => ({
            menuItemId: item.menuItemId,
            quantity: item.quantity,
            notes: item.notes || undefined
          })),
          addressId: selectedAddress,
          customerNotes: customerNotes || undefined,
          idempotencyKey,
          expectedTotal: total,
        }
      });

      if (error) {
        console.error('Error creating order:', error);
        toast.error('Failed to place order. Please try again.');
        setPlacing(false);
        return;
      }

      if (!data?.success) {
        const code = data?.code as string | undefined;
        const message = data?.message as string | undefined;

        console.error('Order creation failed:', data);

        if (code === 'ORDER_LIMIT_EXCEEDED') {
          toast.error(message || 'You already have active orders in progress');
        } else if (code === 'ORDER_TOO_FREQUENT') {
          toast.error(message || 'Please wait a few seconds before placing another order');
        } else if (code === 'RESTAURANT_CLOSED') {
          toast.error(message || 'Restaurant is currently closed');
        } else if (code === 'RESTAURANT_INACTIVE') {
          toast.error(message || 'Restaurant is not available');
        } else if (code === 'MIN_ORDER_AMOUNT_NOT_MET') {
          toast.error(message || 'Order does not meet the minimum amount');
        } else if (code === 'VALIDATION_ERROR') {
          toast.error(message || 'Invalid order details');
        } else {
          toast.error(message || 'Failed to place order. Please try again.');
        }

        setPlacing(false);
        return;
      }
      
      // Success!
      clearCart();
      toast.success('Order placed successfully!');
      navigate(`/order/${data.order.id}`);
      
    } catch (err) {
      console.error('Error placing order:', err);
      toast.error('An error occurred. Please try again.');
    }
    
    setPlacing(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-32">
      {/* Header */}
      <div className="sticky top-0 z-50 glass-card rounded-none border-x-0 border-t-0">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <motion.button
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <ArrowLeft className="w-5 h-5" />
          </motion.button>
          <div>
            <h1 className="font-display text-xl font-bold">Checkout</h1>
            <p className="text-sm text-muted-foreground">From {restaurantName}</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Delivery Address */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-5"
        >
          <div className="flex items-center gap-2 mb-4">
            <MapPin className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">Delivery Address</h2>
          </div>
          
          {addresses.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-muted-foreground mb-3">No addresses found</p>
              <Button onClick={() => navigate('/complete-profile')}>
                Add Address
              </Button>
            </div>
          ) : (
            <RadioGroup
              value={selectedAddress || ''}
              onValueChange={setSelectedAddress}
              className="space-y-3"
            >
              {addresses.map(address => (
                <div
                  key={address.id}
                  className={`flex items-start gap-3 p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    selectedAddress === address.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  }`}
                  onClick={() => setSelectedAddress(address.id)}
                >
                  <RadioGroupItem value={address.id} id={address.id} className="mt-1" />
                  <Label htmlFor={address.id} className="flex-1 cursor-pointer">
                    <p className="font-medium">{address.address_line}</p>
                    <p className="text-sm text-muted-foreground">
                      {address.city}
                      {address.landmark && ` • Near ${address.landmark}`}
                    </p>
                    {address.is_default && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
                        Default
                      </span>
                    )}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          )}
        </motion.div>

        {/* Contact Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card p-5"
        >
          <div className="flex items-center gap-2 mb-4">
            <Phone className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">Contact</h2>
          </div>
          <p className="text-muted-foreground">
            {profile?.full_name} • {profile?.phone}
          </p>
        </motion.div>

        {/* Special Instructions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="glass-card p-5"
        >
          <div className="flex items-center gap-2 mb-4">
            <FileText className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">Special Instructions</h2>
          </div>
          <Textarea
            placeholder="Any special requests for the restaurant? (optional)"
            value={customerNotes}
            onChange={(e) => setCustomerNotes(e.target.value)}
            className="resize-none"
            rows={3}
          />
        </motion.div>

        {/* Payment Method */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="glass-card p-5"
        >
          <div className="flex items-center gap-2 mb-4">
            <CreditCard className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg font-semibold">Payment Method</h2>
          </div>
          
          <RadioGroup
            value={paymentMethod}
            onValueChange={(v) => setPaymentMethod(v as 'cod' | 'manual')}
            className="space-y-3"
          >
            <div
              className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all cursor-pointer ${
                paymentMethod === 'cod'
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => setPaymentMethod('cod')}
            >
              <RadioGroupItem value="cod" id="cod" />
              <Label htmlFor="cod" className="flex items-center gap-3 flex-1 cursor-pointer">
                <Banknote className="w-5 h-5 text-green-600" />
                <div>
                  <p className="font-medium">Cash on Delivery</p>
                  <p className="text-sm text-muted-foreground">Pay when your order arrives</p>
                </div>
              </Label>
            </div>
            
            <div
              className={`flex items-center gap-3 p-4 rounded-xl border-2 transition-all cursor-pointer ${
                paymentMethod === 'manual'
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => setPaymentMethod('manual')}
            >
              <RadioGroupItem value="manual" id="manual" />
              <Label htmlFor="manual" className="flex items-center gap-3 flex-1 cursor-pointer">
                <CreditCard className="w-5 h-5 text-blue-600" />
                <div>
                  <p className="font-medium">Pay Later (UPI/Bank)</p>
                  <p className="text-sm text-muted-foreground">Restaurant will confirm payment manually</p>
                </div>
              </Label>
            </div>
          </RadioGroup>
        </motion.div>

        {/* Order Summary */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="glass-card p-5"
        >
          <h2 className="font-display text-lg font-semibold mb-4">Order Summary</h2>
          
          <div className="space-y-3 mb-4">
            {items.map(item => (
              <div key={item.id} className="flex items-start gap-3">
                <div className="flex items-center gap-1">
                  {item.isVeg && <Leaf className="w-3.5 h-3.5 text-green-500" />}
                  <span className="text-sm font-medium">{item.quantity}x</span>
                </div>
                <span className="flex-1 text-sm">{item.name}</span>
                <span className="text-sm font-medium">₹{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
          
          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Delivery Fee</span>
              <span>₹{deliveryFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-semibold text-lg pt-2 border-t border-border">
              <span>Total</span>
              <span className="text-primary">₹{total.toFixed(2)}</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Place Order Button */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent">
        <div className="max-w-4xl mx-auto">
          <Button
            onClick={handlePlaceOrder}
            disabled={placing || !selectedAddress}
            className="w-full gradient-bg text-primary-foreground font-semibold py-6 rounded-2xl text-lg"
          >
            {placing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Placing Order...
              </>
            ) : (
              <>
                <Check className="w-5 h-5 mr-2" />
                Place Order • ₹{total.toFixed(2)}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
