import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Safety = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-4">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            Safety & Trust
          </h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Safety is shared between customers, restaurants, and delivery
            partners. SANGHX verifies key details for partners and expects
            respectful behavior from all sides during each delivery.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            We monitor delivery timings, cancellation patterns, and incident
            reports to spot problems early. When something goes wrong, our goal
            is to respond quickly and learn from every case.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            If you ever feel unsafe during an order, use in-app contact options
            or reach support immediately so we can investigate and take action.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Safety;

