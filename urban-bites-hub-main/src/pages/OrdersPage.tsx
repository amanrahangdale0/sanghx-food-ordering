import { useEffect, useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { Loader2, Clock } from "lucide-react";

interface OrderRow {
  id: string;
  order_number: string;
  status: string;
  total_amount: number;
  created_at: string;
}

const OrdersPage = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchOrders = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, status, total_amount, created_at, rejection_reason")
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Error fetching orders:", error);
      } else {
        setOrders(data || []);
      }
      setLoading(false);
    };

    fetchOrders();
  }, [user]);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-24 pb-16 space-y-6">
        <h1 className="font-display text-2xl md:text-3xl font-bold">Your Orders</h1>
        <p className="text-sm text-muted-foreground">
          Track your recent orders and reopen detailed tracking when needed.
        </p>

        <GlassCard className="p-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : orders.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No orders yet. Once you place an order, it will appear here.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {orders.map((order) => (
                <li key={order.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-sm">
                      Order #{order.order_number}
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(order.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Status: <span className="uppercase">{order.status}</span>
                    </p>
                    {(order.status === 'rejected' || order.status === 'cancelled') && order.rejection_reason && (
                      <p className="text-xs text-destructive mt-1">
                        Reason: {order.rejection_reason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <p className="text-sm font-semibold">
                      ₹{order.total_amount.toFixed(2)}
                    </p>
                    <Link
                      to={`/track-order/${order.id}`}
                      className="text-xs text-primary hover:underline"
                    >
                      Track order
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default OrdersPage;

