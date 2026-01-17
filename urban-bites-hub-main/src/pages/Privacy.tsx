import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Privacy = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-4">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            Privacy & Data
          </h1>
          <p className="text-sm md:text-base text-muted-foreground">
            We collect only the information needed to create your account,
            place orders, and keep you updated about delivery status. This
            includes basic contact details, addresses, and order history.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Your personal data is never sold. Limited information is shared with
            restaurants and delivery partners strictly for preparing and
            delivering your order.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            As SANGHX grows, this policy will evolve, but the principles stay
            the same: be transparent, collect only what is needed, and protect
            user trust.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Privacy;

