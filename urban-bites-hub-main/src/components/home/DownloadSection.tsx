import { motion } from "framer-motion";
import { Smartphone, ArrowRight, CheckCircle } from "lucide-react";
import { AnimatedButton } from "../ui/AnimatedButton";

const benefits = [
  "Exclusive app-only offers",
  "Faster ordering experience",
  "Real-time order tracking",
  "Save favorite restaurants",
];

const DownloadSection = () => {
  return (
    <section className="py-20 px-4 relative overflow-hidden">
      {/* Background Gradient */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/5 via-secondary/5 to-accent/5" />
      
      <div className="max-w-7xl mx-auto">
        <div className="glass-card rounded-3xl p-8 md:p-12 lg:p-16 relative overflow-hidden">
          {/* Decorative Elements */}
          <motion.div
            className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary/10 blur-3xl"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 8, repeat: Infinity }}
          />
          <motion.div
            className="absolute -bottom-20 -left-20 w-48 h-48 rounded-full bg-secondary/10 blur-3xl"
            animate={{ scale: [1, 0.8, 1] }}
            transition={{ duration: 6, repeat: Infinity }}
          />

          <div className="grid lg:grid-cols-2 gap-10 items-center relative z-10">
            {/* Content */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 mb-6">
                <Smartphone className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium text-primary">Coming Soon</span>
              </div>

              <h2 className="font-display text-3xl md:text-4xl font-bold mb-4">
                Get the <span className="gradient-text">SANGHX</span> App
              </h2>
              <p className="text-muted-foreground mb-8 max-w-md">
                Download our mobile app for the best food ordering experience with exclusive features and offers.
              </p>

              {/* Benefits List */}
              <ul className="space-y-3 mb-8">
                {benefits.map((benefit, idx) => (
                  <motion.li
                    key={benefit}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: idx * 0.1 }}
                    className="flex items-center gap-3"
                  >
                    <CheckCircle className="w-5 h-5 text-primary flex-shrink-0" />
                    <span className="text-sm">{benefit}</span>
                  </motion.li>
                ))}
              </ul>

              {/* App Store Buttons */}
              <div className="flex flex-wrap gap-4">
                <AnimatedButton variant="primary" size="md">
                  <span>Notify Me</span>
                  <ArrowRight className="w-4 h-4" />
                </AnimatedButton>
              </div>
            </motion.div>

            {/* Phone Mockup */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="relative flex justify-center"
            >
              <motion.div
                className="relative"
                animate={{ y: [0, -15, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              >
                {/* Phone Frame */}
                <div className="w-64 h-[500px] bg-foreground rounded-[3rem] p-3 shadow-2xl">
                  <div className="w-full h-full bg-background rounded-[2.5rem] overflow-hidden relative">
                    {/* Notch */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-7 bg-foreground rounded-b-2xl" />
                    
                    {/* Screen Content */}
                    <div className="pt-10 px-4">
                      <div className="flex items-center gap-2 mb-6">
                        <div className="w-8 h-8 rounded-lg gradient-bg flex items-center justify-center">
                          <span className="text-sm font-bold text-primary-foreground">S</span>
                        </div>
                        <span className="font-display font-bold">SANGHX</span>
                      </div>
                      
                      <div className="space-y-3">
                        <div className="h-24 rounded-xl bg-muted animate-pulse" />
                        <div className="grid grid-cols-4 gap-2">
                          {[1, 2, 3, 4].map((i) => (
                            <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
                          ))}
                        </div>
                        <div className="h-28 rounded-xl bg-muted animate-pulse" />
                        <div className="h-28 rounded-xl bg-muted animate-pulse" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Floating Elements around phone */}
                <motion.div
                  className="absolute -left-8 top-1/4 glass-card p-2 rounded-xl shadow-lg"
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 3, repeat: Infinity }}
                >
                  <span className="text-2xl">🍕</span>
                </motion.div>
                <motion.div
                  className="absolute -right-8 top-1/3 glass-card p-2 rounded-xl shadow-lg"
                  animate={{ y: [0, 10, 0] }}
                  transition={{ duration: 3.5, repeat: Infinity }}
                >
                  <span className="text-2xl">🍔</span>
                </motion.div>
                <motion.div
                  className="absolute -left-4 bottom-1/4 glass-card p-2 rounded-xl shadow-lg"
                  animate={{ y: [0, 8, 0] }}
                  transition={{ duration: 4, repeat: Infinity }}
                >
                  <span className="text-2xl">🍜</span>
                </motion.div>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DownloadSection;
