import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const About = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10">
          <h1 className="font-display text-2xl md:text-3xl font-bold mb-4">
            About SANGHX
          </h1>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            SANGHX started as a late-night idea between engineering students who
            were tired of slow, confusing food apps. The result is a calmer,
            faster platform that respects both your time and your wallet.
          </p>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            Instead of chasing every city at once, SANGHX focuses on one
            neighborhood at a time. We work closely with local kitchens,
            understand their rhythms, and build tools that make ordering feel
            human again.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Behind the screens are real students learning, shipping, and
            improving with every order. Every screen you tap and every order you
            place helps shape a better local food ecosystem.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default About;

