import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { GlassCard } from "@/components/ui/GlassCard";

const Vision = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 pt-28 pb-16">
        <GlassCard className="p-8 md:p-10">
          <h1 className="font-display text-2xl md:text-3xl font-bold mb-4">
            Our Vision
          </h1>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            Food delivery should feel personal, predictable, and honest. SANGHX
            aims to become the default layer that connects hungry people to
            nearby kitchens with less friction and more clarity.
          </p>
          <p className="text-sm md:text-base text-muted-foreground mb-4">
            We care about three things: clear communication, reliable timings,
            and fair opportunity for local restaurants and delivery partners.
            Every feature we ship is measured against these values.
          </p>
          <p className="text-sm md:text-base text-muted-foreground">
            Over time, we see SANGHX as a platform where students, small
            businesses, and local riders can all grow together without losing
            the warmth of a neighborhood experience.
          </p>
        </GlassCard>
      </main>
      <Footer />
    </div>
  );
};

export default Vision;

