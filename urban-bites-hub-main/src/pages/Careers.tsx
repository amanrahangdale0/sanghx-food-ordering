import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Careers = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10">
          <h1 className="font-display text-2xl md:text-3xl font-bold mb-4">
            Careers at SANGHX
          </h1>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            SANGHX is still small, but we are serious about building a real
            product, not just a college project. We look for people who enjoy
            solving practical problems for restaurants, riders, and customers.
          </p>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            If you like owning features end to end, learning fast, and shipping
            in tight feedback loops, you will fit well with the team.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            To explore internships or collaborations, write to us at{" "}
            <span className="font-medium text-primary">
              careers@sanghx.app
            </span>{" "}
            with a short note about what you would like to build.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Careers;

