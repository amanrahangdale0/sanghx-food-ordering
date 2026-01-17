import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const HowItWorks = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-6">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            How SANGHX Works
          </h1>
          <section>
            <h2 className="font-display text-lg md:text-xl font-semibold mb-2">
              1. Choose your restaurant
            </h2>
            <p className="text-sm md:text-base text-muted-foreground">
              Browse nearby kitchens, see realistic delivery times, and check
              simple menus without endless popups or distractions.
            </p>
          </section>
          <section>
            <h2 className="font-display text-lg md:text-xl font-semibold mb-2">
              2. Place your order
            </h2>
            <p className="text-sm md:text-base text-muted-foreground">
              Add your favorites to the cart, confirm the address, and choose
              your payment method. We keep the steps short and clear so you do
              not lose time.
            </p>
          </section>
          <section>
            <h2 className="font-display text-lg md:text-xl font-semibold mb-2">
              3. Track with clarity
            </h2>
            <p className="text-sm md:text-base text-muted-foreground">
              From accepted to prepared to delivered, SANGHX keeps you informed
              with a clean timeline instead of noisy notifications.
            </p>
          </section>
          <section>
            <h2 className="font-display text-lg md:text-xl font-semibold mb-2">
              4. Learn and improve
            </h2>
            <p className="text-sm md:text-base text-muted-foreground">
              Every completed order feeds into our metrics so we can spot delays,
              support restaurants better, and keep delivery partners safer on
              the road.
            </p>
          </section>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default HowItWorks;

