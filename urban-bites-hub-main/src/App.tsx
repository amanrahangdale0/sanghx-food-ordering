import { useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AppIntro } from "@/components/intro/AppIntro";
import { AnimatePresence, motion } from "framer-motion";
import { supabaseConfigured } from "@/integrations/supabase/client";
import { ConfigError } from "@/components/system/ConfigError";
import { ConnectionStatus } from "@/components/system/ConnectionStatus";

import Index from "./pages/Index";
import Auth from "./pages/Auth";
import AuthCallback from "./pages/AuthCallback";
import CompleteProfile from "./pages/CompleteProfile";
import About from "./pages/About";
import Vision from "./pages/Vision";
import HowItWorks from "./pages/HowItWorks";
import Careers from "./pages/Careers";
import Contact from "./pages/Contact";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Safety from "./pages/Safety";
import RefundPolicy from "./pages/RefundPolicy";
import Checkout from "./pages/Checkout";
import CustomerDashboard from "./pages/customer/CustomerDashboard";
import RestaurantsPage from "./pages/RestaurantsPage";
import OrdersPage from "./pages/OrdersPage";
import Restaurant from "./pages/Restaurant";
import RestaurantDashboard from "./pages/restaurant/RestaurantDashboard";
import DeliveryDashboard from "./pages/delivery/DeliveryDashboard";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminVerify from "./pages/admin/AdminVerify";
import RegisterRestaurant from "./pages/register/RegisterRestaurant";
import RegisterDelivery from "./pages/register/RegisterDelivery";
import OrderTracking from "./pages/OrderTracking";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => {
  const [showIntro, setShowIntro] = useState(false);

  if (!supabaseConfigured) {
    return <ConfigError />;
  }

  useEffect(() => {
    // Check if intro has been seen
    try {
      const hasSeenIntro = localStorage.getItem("sanghx_intro_seen");
      if (!hasSeenIntro) {
        setShowIntro(true);
      }
    } catch (e) {
      console.warn("LocalStorage access denied, skipping intro check:", e);
      // Fallback: Show intro or skip? 
      // Safer to skip intro if we can't remember it, to avoid annoyance? 
      // Or show it once per session? 
      // Let's default to NOT showing if storage fails, to be safe.
      setShowIntro(false);
    }
  }, []);

  const handleIntroComplete = () => {
    try {
      localStorage.setItem("sanghx_intro_seen", "true");
    } catch (e) {
      console.warn("LocalStorage write failed:", e);
    }
    setShowIntro(false);
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <ConnectionStatus />
            <AnimatePresence mode="wait">
              {showIntro ? (
                <AppIntro key="intro" onComplete={handleIntroComplete} />
              ) : (
                <motion.div
                  key="app"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5 }}
                >
                  <BrowserRouter>
                    <Routes>
                      <Route path="/" element={<Index />} />
                      <Route path="/auth" element={<Auth />} />
                      <Route path="/login" element={<Auth />} />
                      <Route path="/complete-profile" element={<ProtectedRoute requireProfile={false}><CompleteProfile /></ProtectedRoute>} />
                      <Route path="/about" element={<About />} />
                      <Route path="/vision" element={<Vision />} />
                      <Route path="/how-it-works" element={<HowItWorks />} />
                      <Route path="/careers" element={<Careers />} />
                      <Route path="/contact" element={<Contact />} />
                      <Route path="/legal/terms" element={<Terms />} />
                      <Route path="/legal/privacy" element={<Privacy />} />
                      <Route path="/legal/safety" element={<Safety />} />
                      <Route path="/restaurants" element={<ProtectedRoute><RestaurantsPage /></ProtectedRoute>} />
                      <Route path="/dashboard" element={<ProtectedRoute><CustomerDashboard /></ProtectedRoute>} />
                      <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
                      <Route path="/restaurant/dashboard" element={<ProtectedRoute allowedRoles={['restaurant_pending', 'restaurant_active']}><RestaurantDashboard /></ProtectedRoute>} />
                      <Route path="/restaurant/:id" element={<ProtectedRoute><Restaurant /></ProtectedRoute>} />
                      <Route path="/delivery" element={<ProtectedRoute allowedRoles={['delivery_pending', 'delivery_active']}><DeliveryDashboard /></ProtectedRoute>} />
                      <Route path="/partner/dashboard" element={<ProtectedRoute allowedRoles={['delivery_pending', 'delivery_active']}><DeliveryDashboard /></ProtectedRoute>} />
                      <Route path="/admin/verify" element={<ProtectedRoute allowedRoles={['admin']} requireAdminVerification={false}><AdminVerify /></ProtectedRoute>} />
                      <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/admin/restaurants" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/admin/partners" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/admin/orders" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/admin/errors" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
                      <Route path="/register/restaurant" element={<ProtectedRoute><RegisterRestaurant /></ProtectedRoute>} />
                      <Route path="/register/delivery" element={<ProtectedRoute><RegisterDelivery /></ProtectedRoute>} />
                      <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
                      <Route path="/order/:id" element={<ProtectedRoute><OrderTracking /></ProtectedRoute>} />
                      <Route path="/track-order/:id" element={<ProtectedRoute><OrderTracking /></ProtectedRoute>} />
                      <Route path="/terms" element={<Terms />} />
                      <Route path="/privacy" element={<Privacy />} />
                      <Route path="/refund-policy" element={<RefundPolicy />} />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </BrowserRouter>
                </motion.div>
              )}
            </AnimatePresence>
          </TooltipProvider>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
