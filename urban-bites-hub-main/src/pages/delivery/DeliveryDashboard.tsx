import React from 'react';
import Navbar from '@/components/layout/Navbar';
import { DeliveryDashboard as DeliveryDashboardComponent } from '@/components/delivery/DeliveryDashboard';

const DeliveryDashboard = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <DeliveryDashboardComponent />
    </div>
  );
};

export default DeliveryDashboard;

