import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const RefundPolicy = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-4">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            Refund Policy
          </h1>
          <p className="text-sm md:text-base text-muted-foreground">
            SANGHX works with restaurants and delivery partners to ensure each
            order reaches you in the condition promised. Because food is
            perishable, refunds are evaluated case by case.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            If there is a serious issue with your order (missing items,
            incorrect order, unsafe packaging), please report it through the app
            or contact support as soon as possible with clear details and, if
            possible, photos.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Depending on the situation, we may coordinate with the restaurant to
            offer a replacement, partial credit, or a refund. Repeated misuse or
            false reports may result in restrictions on account-level refunds to
            protect restaurants and riders.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default RefundPolicy;

