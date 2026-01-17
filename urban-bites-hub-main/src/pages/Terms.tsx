import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Terms = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-4">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            Terms & Conditions
          </h1>
          <p className="text-sm md:text-base text-muted-foreground">
            SANGHX connects customers, restaurants, and delivery partners. When
            you place an order, you agree to share the necessary details with
            these parties so your food can be prepared and delivered safely.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Estimated delivery times are based on live information but can vary
            due to traffic, weather, and restaurant load. If an order needs to
            be cancelled or adjusted, we will always aim to communicate clearly
            through the app.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Abuse of the platform, riders, or restaurant staff is not accepted.
            Accounts involved in repeated misuse may be restricted to protect
            the wider community.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Terms;

