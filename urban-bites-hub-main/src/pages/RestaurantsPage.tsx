import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import RestaurantsSection from "@/components/home/RestaurantsSection";

const RestaurantsPage = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-20">
        <RestaurantsSection />
      </main>
      <Footer />
    </div>
  );
};

export default RestaurantsPage;

