import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, MapPin, Phone, Clock, Check, ChefHat, Bike, Package, Home, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { realtimeGuard } from '@/lib/realtime';

type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready_for_pickup' | 'picked_up' | 'on_the_way' | 'delivered' | 'cancelled' | 'rejected';

interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  delivery_address: string;
  delivery_landmark: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  customer_phone: string;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  estimated_delivery_time: number | null;
  placed_at: string;
  accepted_at: string | null;
  ready_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  customer_notes: string | null;
  restaurant_id: string;
  delivery_partner_id: string | null;
}

interface Restaurant {
  id: string;
  name: string;
  phone: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

interface DeliveryPartner {
  id: string;
  user_id: string;
  vehicle_type: string;
  vehicle_number: string;
  current_latitude: number | null;
  current_longitude: number | null;
  is_online: boolean;
}

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

const statusSteps: { status: OrderStatus; label: string; icon: React.ReactNode }[] = [
  { status: 'placed', label: 'Order Placed', icon: <Package className="w-5 h-5" /> },
  { status: 'accepted', label: 'Accepted', icon: <Check className="w-5 h-5" /> },
  { status: 'preparing', label: 'Preparing', icon: <ChefHat className="w-5 h-5" /> },
  { status: 'ready_for_pickup', label: 'Ready', icon: <Package className="w-5 h-5" /> },
  { status: 'picked_up', label: 'Picked Up', icon: <Bike className="w-5 h-5" /> },
  { status: 'delivered', label: 'Delivered', icon: <Home className="w-5 h-5" /> },
];

const OrderTracking = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const mapRef = useRef<HTMLDivElement>(null);
  
  const [order, setOrder] = useState<Order | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [deliveryPartner, setDeliveryPartner] = useState<DeliveryPartner | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    if (!id || !user) return;
    
    const fetchOrder = async () => {
      // Fetch order
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', id)
        .single();
      
      if (orderError || !orderData) {
        console.error('Error fetching order:', orderError);
        navigate('/');
        return;
      }
      
      setOrder(orderData);
      
      // Fetch restaurant
      const { data: restaurantData } = await supabase
        .from('restaurants')
        .select('id, name, phone, address, latitude, longitude')
        .eq('id', orderData.restaurant_id)
        .single();
      
      if (restaurantData) {
        setRestaurant(restaurantData);
      }
      
      // Fetch order items
      const { data: itemsData } = await supabase
        .from('order_items')
        .select('id, name, quantity, price')
        .eq('order_id', id);
      
      setOrderItems(itemsData || []);
      
      // Fetch delivery partner if assigned
      if (orderData.delivery_partner_id) {
        const { data: partnerData } = await supabase
          .from('delivery_partners')
          .select('*')
          .eq('id', orderData.delivery_partner_id)
          .single();
        
        if (partnerData) {
          setDeliveryPartner(partnerData);
        }
      }
      
      setLoading(false);
    };
    
    fetchOrder();
    
    const channel = realtimeGuard.createChannel(`order-${id}`, {
      userId: user.id,
      source: 'order-tracking:order',
    });

    if (!channel) {
      return;
    }

    channel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${id}`,
        },
        (payload) => {
          const updated = payload.new as Order;
          setOrder(updated);

          if (
            updated.status === 'delivered' ||
            updated.status === 'cancelled' ||
            updated.status === 'rejected'
          ) {
            realtimeGuard.removeChannel(channel);
          }
        },
      )
      .subscribe();
    
    return () => {
      realtimeGuard.removeChannel(channel);
    };
  }, [id, user, navigate]);

  useEffect(() => {
    if (!order?.delivery_partner_id) return;
    if (
      order.status === 'delivered' ||
      order.status === 'cancelled' ||
      order.status === 'rejected'
    ) {
      return;
    }
    
    if (!user) return;

    const channel = realtimeGuard.createChannel(`partner-${order.delivery_partner_id}`, {
      userId: user.id,
      source: 'order-tracking:partner',
    });

    if (!channel) {
      return;
    }

    channel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'delivery_partners',
          filter: `id=eq.${order.delivery_partner_id}`,
        },
        (payload) => {
          setDeliveryPartner(payload.new as DeliveryPartner);
        },
      )
      .subscribe();
    
    return () => {
      realtimeGuard.removeChannel(channel);
    };
  }, [order?.delivery_partner_id, order?.status, user]);

  const getStatusIndex = (status: OrderStatus) => {
    return statusSteps.findIndex(s => s.status === status);
  };

  const currentStepIndex = order ? getStatusIndex(order.status) : -1;

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold mb-2">Order not found</h2>
          <Button onClick={() => navigate('/')}>Go Home</Button>
        </div>
      </div>
    );
  }

  const isCancelled = order.status === 'cancelled' || order.status === 'rejected';

  return (
    <div className="min-h-screen bg-background pb-8">
      {/* Header */}
      <div className="sticky top-0 z-50 glass-card rounded-none border-x-0 border-t-0">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <motion.button
            onClick={() => navigate('/customer')}
            className="p-2 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <ArrowLeft className="w-5 h-5" />
          </motion.button>
          <div>
            <h1 className="font-display text-xl font-bold">Order #{order.order_number}</h1>
            <p className="text-sm text-muted-foreground">
              {new Date(order.placed_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit'
              })}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Map Placeholder */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card overflow-hidden"
        >
          <div
            ref={mapRef}
            className="h-64 md:h-80 bg-muted flex items-center justify-center"
          >
            <div className="text-center">
              <MapPin className="w-12 h-12 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                {deliveryPartner?.current_latitude && deliveryPartner?.current_longitude
                  ? 'Tracking delivery partner location...'
                  : 'Map will show when delivery starts'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Google Maps integration required
              </p>
            </div>
          </div>
        </motion.div>

        {/* Status Timeline */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card p-5"
        >
          <h2 className="font-display text-lg font-semibold mb-6">Order Status</h2>
          
          {isCancelled ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-3">
                <span className="text-2xl">❌</span>
              </div>
              <p className="font-semibold text-destructive">
                Order {order.status === 'cancelled' ? 'Cancelled' : 'Rejected'}
              </p>
              {order.rejection_reason && (
                <p className="text-sm text-muted-foreground mt-2">
                  Reason: {order.rejection_reason}
                </p>
              )}
              <p className="text-sm text-muted-foreground mt-4">
                A refund has been initiated to your original payment method.
              </p>
            </div>
          ) : (
            <div className="relative">
              {/* Progress Line */}
              <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-muted" />
              <div
                className="absolute left-6 top-0 w-0.5 gradient-bg transition-all duration-500"
                style={{
                  height: `${Math.min(100, (currentStepIndex / (statusSteps.length - 1)) * 100)}%`
                }}
              />
              
              <div className="space-y-6">
                {statusSteps.map((step, index) => {
                  const isComplete = index <= currentStepIndex;
                  const isCurrent = index === currentStepIndex;
                  
                  return (
                    <div key={step.status} className="flex items-center gap-4">
                      <div
                        className={`relative z-10 w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                          isComplete
                            ? 'gradient-bg text-primary-foreground shadow-glow'
                            : 'bg-muted text-muted-foreground'
                        } ${isCurrent ? 'scale-110' : ''}`}
                      >
                        {step.icon}
                      </div>
                      <div>
                        <p className={`font-medium ${isComplete ? '' : 'text-muted-foreground'}`}>
                          {step.label}
                        </p>
                        {isCurrent && order.estimated_delivery_time && step.status !== 'delivered' && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            Est. {order.estimated_delivery_time} mins
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>

        {/* Delivery Partner Info */}
        {deliveryPartner && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="glass-card p-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full gradient-bg flex items-center justify-center text-primary-foreground">
                  <Bike className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-semibold">Delivery Partner</p>
                  <p className="text-sm text-muted-foreground">
                    {deliveryPartner.vehicle_type} • {deliveryPartner.vehicle_number}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm">
                <Phone className="w-4 h-4 mr-1" />
                Call
              </Button>
            </div>
          </motion.div>
        )}

        {/* Restaurant Info */}
        {restaurant && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="glass-card p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{restaurant.name}</p>
                <p className="text-sm text-muted-foreground">{restaurant.address}</p>
              </div>
              <Button variant="outline" size="sm">
                <Phone className="w-4 h-4 mr-1" />
                Call
              </Button>
            </div>
          </motion.div>
        )}

        {/* Delivery Address */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="glass-card p-5"
        >
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-primary mt-0.5" />
            <div>
              <p className="font-semibold">Delivery Address</p>
              <p className="text-sm text-muted-foreground">
                {order.delivery_address}
                {order.delivery_landmark && ` • Near ${order.delivery_landmark}`}
              </p>
            </div>
          </div>
        </motion.div>

        {/* Order Items */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="glass-card p-5"
        >
          <h2 className="font-display text-lg font-semibold mb-4">Order Details</h2>
          
          <div className="space-y-3 mb-4">
            {orderItems.map(item => (
              <div key={item.id} className="flex justify-between">
                <span className="text-sm">
                  {item.quantity}x {item.name}
                </span>
                <span className="text-sm font-medium">₹{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>
          
          <div className="border-t border-border pt-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>₹{order.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Delivery Fee</span>
              <span>₹{order.delivery_fee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-semibold pt-2 border-t border-border">
              <span>Total</span>
              <span className="text-primary">₹{order.total_amount.toFixed(2)}</span>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default OrderTracking;
