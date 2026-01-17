import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Contact = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10 space-y-4">
          <h1 className="font-display text-2xl md:text-3xl font-bold">
            Contact Us
          </h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Have feedback, partnership ideas, or an issue with an order?
            SANGHX is built to listen. Reach out using the channels below and
            someone from the small but dedicated team will respond as soon as
            possible.
          </p>
          <div className="space-y-2 text-sm md:text-base text-muted-foreground">
            <p>
              Email:{" "}
              <span className="font-medium text-primary">
                support@sanghx.app
              </span>
            </p>
            <p>
              For restaurant onboarding:{" "}
              <span className="font-medium text-primary">
                partners@sanghx.app
              </span>
            </p>
            <p>
              For delivery partners:{" "}
              <span className="font-medium text-primary">
                riders@sanghx.app
              </span>
            </p>
          </div>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Contact;

