import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Icon } from 'leaflet';
import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';

// Fix for default marker icon in React-Leaflet
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete (Icon.Default.prototype as any)._getIconUrl;
Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Custom icons
const restaurantIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/4287/4287725.png', // Restaurant icon
  iconSize: [32, 32],
  iconAnchor: [16, 32],
  popupAnchor: [0, -32],
});

const userIcon = new Icon({
  iconUrl: 'https://cdn-icons-png.flaticon.com/512/1077/1077114.png', // User icon
  iconSize: [32, 32],
  iconAnchor: [16, 32],
  popupAnchor: [0, -32],
});

interface OrderLocation {
  id: string;
  restaurantName: string;
  customerName: string;
  status: string;
  totalAmount: number;
  restaurantLat: number;
  restaurantLng: number;
  userLat: number;
  userLng: number;
}

const LiveOrderMap = () => {
  const [orders, setOrders] = useState<OrderLocation[]>([]);

  // Simulate fetching live orders with location data
  useEffect(() => {
    // In a real app, we would fetch this from Supabase with joins on Addresses/Restaurants
    // For now, we mock it to demonstrate the Admin Dashboard feature
    const mockOrders: OrderLocation[] = [
      {
        id: '1',
        restaurantName: 'The Italian Kitchen',
        customerName: 'Alice Johnson',
        status: 'preparing',
        totalAmount: 45.50,
        restaurantLat: 40.7128,
        restaurantLng: -74.0060,
        userLat: 40.7150,
        userLng: -74.0090,
      },
      {
        id: '2',
        restaurantName: 'Saffron Spice',
        customerName: 'Bob Smith',
        status: 'on_the_way',
        totalAmount: 32.00,
        restaurantLat: 40.7200,
        restaurantLng: -73.9900,
        userLat: 40.7250,
        userLng: -73.9950,
      },
      {
        id: '3',
        restaurantName: 'Burger Republic',
        customerName: 'Charlie Brown',
        status: 'delivered',
        totalAmount: 28.75,
        restaurantLat: 40.7300,
        restaurantLng: -74.0100,
        userLat: 40.7320,
        userLng: -74.0150,
      },
    ];
    setOrders(mockOrders);
  }, []);

  return (
    <Card className="col-span-4 h-[600px] flex flex-col">
      <CardHeader>
        <CardTitle>Live Order Map</CardTitle>
      </CardHeader>
      <CardContent className="flex-1 p-0 relative z-0">
        <MapContainer 
          center={[40.7200, -74.0000]} 
          zoom={13} 
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          
          {orders.map((order) => (
            <div key={order.id}>
              {/* Restaurant Marker */}
              <Marker position={[order.restaurantLat, order.restaurantLng]} icon={restaurantIcon}>
                <Popup>
                  <div className="font-semibold">{order.restaurantName}</div>
                  <div className="text-xs text-muted-foreground">Source</div>
                </Popup>
              </Marker>

              {/* User Marker */}
              <Marker position={[order.userLat, order.userLng]} icon={userIcon}>
                <Popup>
                  <div className="flex flex-col gap-1">
                    <span className="font-bold">Order #{order.id}</span>
                    <span>{order.customerName}</span>
                    <Badge variant="outline" className="w-fit">{order.status}</Badge>
                    <span className="font-mono">${order.totalAmount.toFixed(2)}</span>
                  </div>
                </Popup>
              </Marker>
            </div>
          ))}
        </MapContainer>
      </CardContent>
    </Card>
  );
};

export default LiveOrderMap;
