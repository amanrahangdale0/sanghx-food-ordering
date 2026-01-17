import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/home/HeroSection";
import CategoriesSection from "@/components/home/CategoriesSection";
import RestaurantsSection from "@/components/home/RestaurantsSection";
import FeaturesSection from "@/components/home/FeaturesSection";
import DownloadSection from "@/components/home/DownloadSection";

const Index = () => {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main>
        <HeroSection />
        <CategoriesSection />
        <RestaurantsSection />
        <FeaturesSection />
        <DownloadSection />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
