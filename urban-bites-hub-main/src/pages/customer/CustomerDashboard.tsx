import React from 'react';
import Navbar from '@/components/layout/Navbar';
import HeroSection from '@/components/home/HeroSection';
import CategoriesSection from '@/components/home/CategoriesSection';
import RestaurantsSection from '@/components/home/RestaurantsSection';
import FeaturesSection from '@/components/home/FeaturesSection';
import DownloadSection from '@/components/home/DownloadSection';
import Footer from '@/components/layout/Footer';
import { NotificationsPanel } from '@/components/ui/notifications';

const CustomerDashboard = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <HeroSection />
        <div className="container py-8">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="space-y-6">
              <CategoriesSection />
              <RestaurantsSection />
              <FeaturesSection />
              <DownloadSection />
            </div>
            <div className="space-y-6">
              <NotificationsPanel />
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default CustomerDashboard;
