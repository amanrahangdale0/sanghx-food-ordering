import { motion } from "framer-motion";
import { MapPin, Search, User, Menu, X, LogOut, ChefHat, Bike, Shield } from "lucide-react";
import { useState } from "react";
import { AnimatedButton } from "../ui/AnimatedButton";
import { NotificationBell } from "../ui/notifications";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import CartSheet from "../cart/CartSheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { user, profile, role, signOut, loading } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const getDashboardLink = () => {
    if (!role) return '/dashboard';
    if (role === 'admin') return '/admin';
    if (role === 'restaurant_active' || role === 'restaurant_pending') return '/restaurant/dashboard';
    // Delivery app flows are out of scope for the current customer/admin product surface.
    // Delivery roles, if present, fall back to the standard customer dashboard.
    if (role === 'delivery_active' || role === 'delivery_pending') return '/dashboard';
    return '/dashboard';
  };

  const getRoleIcon = () => {
    if (role === 'admin') return <Shield className="w-4 h-4" />;
    if (role === 'restaurant_active' || role === 'restaurant_pending') return <ChefHat className="w-4 h-4" />;
    // Delivery roles share the generic user icon in this scope
    return <User className="w-4 h-4" />;
  };

  const getRoleLabel = () => {
    if (role === 'admin') return 'Admin Dashboard';
    if (role === 'restaurant_active') return 'Restaurant Dashboard';
    if (role === 'restaurant_pending') return 'Restaurant (Pending)';
    // Delivery roles fall back to generic account label while delivery UI is disabled
    return 'My Account';
  };

  return (
    <motion.nav
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
      className="fixed top-0 left-0 right-0 z-50 px-4 py-3"
    >
      <div className="max-w-7xl mx-auto">
        <div className="glass-card px-4 py-3 md:px-6 md:py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <motion.div
              className="w-10 h-10 rounded-xl bg-background flex items-center justify-center overflow-hidden"
              whileHover={{ rotate: 6 }}
            >
              <img
                src="/sanghx-logo.png"
                alt="SANGHX logo"
                className="w-full h-full object-cover"
              />
            </motion.div>
            <div className="hidden sm:flex flex-col leading-tight">
              <span className="font-display text-xl font-bold tracking-tight">
                SANGHX
              </span>
              <span className="text-xs text-muted-foreground">
                Simple. Fast. Reliable.
              </span>
            </div>
          </Link>

          {/* Location - Desktop */}
          <motion.div
            className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl bg-muted/50 cursor-pointer hover:bg-muted transition-colors"
            whileHover={{ scale: 1.02 }}
          >
            <MapPin className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Deliver to:</span>
            <span className="text-sm text-muted-foreground">Mumbai, MH</span>
          </motion.div>

          {/* Search Bar - Desktop */}
          <div className="hidden lg:flex items-center flex-1 max-w-md mx-6">
            <div className="relative w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search for restaurants, cuisines..."
                className="w-full pl-11 pr-4 py-2.5 rounded-xl bg-muted/50 border border-transparent focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {/* Cart */}
            <CartSheet />

            {/* Notifications */}
            {/* <NotificationBell /> */}

            {/* Auth - Desktop */}
            {loading ? (
              <div className="hidden md:flex w-20 h-9 rounded-lg bg-muted/50 animate-pulse" />
            ) : user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <motion.button
                    className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
                    whileHover={{ scale: 1.02 }}
                  >
                    <div className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center text-primary-foreground">
                      {profile?.full_name?.[0]?.toUpperCase() || <User className="w-4 h-4" />}
                    </div>
                    <span className="text-sm font-medium max-w-24 truncate">
                      {profile?.full_name || 'User'}
                    </span>
                  </motion.button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => navigate(getDashboardLink())}>
                    {getRoleIcon()}
                    <span className="ml-2">{getRoleLabel()}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut className="w-4 h-4" />
                    <span className="ml-2">Sign Out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <AnimatedButton
                variant="ghost"
                size="sm"
                className="hidden md:flex"
                onClick={() => navigate('/auth')}
              >
                <User className="w-4 h-4" />
                <span>Login</span>
              </AnimatedButton>
            )}

            {/* Mobile Menu Toggle */}
            <motion.button
              className="md:hidden p-2.5 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
              onClick={() => setIsOpen(!isOpen)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </motion.button>
          </div>
        </div>

        {/* Mobile Menu */}
        <motion.div
          initial={false}
          animate={isOpen ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
          className="md:hidden overflow-hidden"
        >
          <div className="glass-card mt-2 p-4 space-y-4">
            {/* Mobile Search */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search restaurants..."
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-muted/50 border border-transparent focus:border-primary focus:outline-none text-sm"
              />
            </div>

            {/* Mobile Location */}
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-muted/50">
              <MapPin className="w-4 h-4 text-primary" />
              <span className="text-sm">Mumbai, MH</span>
            </div>

            {/* Mobile Auth */}
            {loading ? (
              <div className="w-full h-12 rounded-xl bg-muted/50 animate-pulse" />
            ) : user ? (
              <div className="space-y-2">
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-muted/50">
                  <div className="w-10 h-10 rounded-lg gradient-bg flex items-center justify-center text-primary-foreground font-semibold">
                    {profile?.full_name?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{profile?.full_name || 'User'}</p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                </div>
                <AnimatedButton
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setIsOpen(false);
                    navigate(getDashboardLink());
                  }}
                >
                  {getRoleIcon()}
                  <span>{getRoleLabel()}</span>
                </AnimatedButton>
                <AnimatedButton
                  variant="ghost"
                  className="w-full text-destructive hover:text-destructive"
                  onClick={() => {
                    setIsOpen(false);
                    handleSignOut();
                  }}
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </AnimatedButton>
              </div>
            ) : (
              <AnimatedButton
                variant="primary"
                className="w-full"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/auth');
                }}
              >
                <User className="w-4 h-4" />
                <span>Login / Sign Up</span>
              </AnimatedButton>
            )}
          </div>
        </motion.div>
      </div>
    </motion.nav>
  );
};

export default Navbar;
