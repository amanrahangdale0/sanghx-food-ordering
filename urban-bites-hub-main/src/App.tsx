import { useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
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
import ResetPassword from "./pages/ResetPassword";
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

const AppContent = () => {
  const [showIntro, setShowIntro] = useState(false);
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Check if intro has been seen
    try {
      const hasSeenIntro = localStorage.getItem("hasSeenIntro");
      if (!hasSeenIntro) {
        setShowIntro(true);
      }
    } catch (e) {
      console.warn("LocalStorage access denied, skipping intro check:", e);
      setShowIntro(false);
    }
  }, []);

  const handleIntroComplete = () => {
    try {
      localStorage.setItem("hasSeenIntro", "true");
    } catch (e) {
      console.warn("LocalStorage write failed:", e);
    }
    setShowIntro(false);
    
    // User Requirement: "If !session → Redirect to Login Else → Home"
    if (!user) {
      navigate('/login');
    }
  };

  if (showIntro) {
    return <AppIntro key="intro" onComplete={handleIntroComplete} />;
  }

  return (
    <motion.div
      key="app"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
    >
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        
        {/* Protected Routes */}
        <Route
          path="/complete-profile"
          element={
            <ProtectedRoute requireProfile={false}>
              <CompleteProfile />
            </ProtectedRoute>
          }
        />
        
        {/* Customer Routes */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <CustomerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/restaurants"
          element={
            <ProtectedRoute>
              <RestaurantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/restaurant/:id"
          element={
            <ProtectedRoute>
              <Restaurant />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/track-order/:orderId"
          element={
            <ProtectedRoute>
              <OrderTracking />
            </ProtectedRoute>
          }
        />

        {/* Restaurant Routes */}
        <Route
          path="/restaurant/dashboard"
          element={
            <ProtectedRoute allowedRoles={['restaurant', 'admin']}>
              <RestaurantDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/register-restaurant"
          element={
            <ProtectedRoute>
              <RegisterRestaurant />
            </ProtectedRoute>
          }
        />

        {/* Delivery Routes (disabled under current scope) */}
        {false && (
          <>
            <Route
              path="/delivery/dashboard"
              element={
                <ProtectedRoute allowedRoles={['delivery', 'admin']}>
                  <DeliveryDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/register-delivery"
              element={
                <ProtectedRoute>
                  <RegisterDelivery />
                </ProtectedRoute>
              }
            />
          </>
        )}

        {/* Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/verify"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminVerify />
            </ProtectedRoute>
          }
        />

        {/* Public Pages */}
        <Route path="/about" element={<About />} />
        <Route path="/vision" element={<Vision />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/careers" element={<Careers />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/safety" element={<Safety />} />
        <Route path="/refund-policy" element={<RefundPolicy />} />
        
        <Route path="*" element={<NotFound />} />
      </Routes>
    </motion.div>
  );
};

const App = () => {
  if (!supabaseConfigured) {
    return <ConfigError />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <CartProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <ConnectionStatus />
              <AnimatePresence mode="wait">
                <AppContent />
              </AnimatePresence>
            </TooltipProvider>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
