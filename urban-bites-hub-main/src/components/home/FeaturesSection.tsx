import { motion } from "framer-motion";
import { MapPin, Shield, Clock, CreditCard } from "lucide-react";
import { GlassCard } from "../ui/GlassCard";

const features = [
  {
    icon: MapPin,
    title: "Live Tracking",
    description: "Track your order in real-time with GPS-enabled delivery partners",
    color: "from-blue-500 to-cyan-500",
  },
  {
    icon: Clock,
    title: "Fast Delivery",
    description: "Get your food delivered hot and fresh within 30 minutes",
    color: "from-orange-500 to-amber-500",
  },
  {
    icon: Shield,
    title: "Verified Partners",
    description: "All restaurants and riders are verified for your safety",
    color: "from-green-500 to-emerald-500",
  },
  {
    icon: CreditCard,
    title: "Cash on Delivery",
    description: "Pay conveniently when your order arrives at your doorstep",
    color: "from-purple-500 to-pink-500",
  },
];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  show: { opacity: 1, y: 0, scale: 1 },
};

const FeaturesSection = () => {
  return (
    <section className="py-20 px-4">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-14"
        >
          <h2 className="font-display text-3xl md:text-4xl font-bold mb-4">
            Why Choose <span className="gradient-text">SANGHX?</span>
          </h2>
          <p className="text-muted-foreground max-w-lg mx-auto">
            We're committed to delivering not just food, but an exceptional experience
          </p>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          {features.map((feature, idx) => (
            <motion.div key={feature.title} variants={item}>
              <GlassCard className="p-6 h-full text-center group">
                <motion.div
                  className={`w-16 h-16 mx-auto mb-5 rounded-2xl bg-gradient-to-br ${feature.color} flex items-center justify-center shadow-lg`}
                  whileHover={{ scale: 1.1, rotate: 5 }}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  <feature.icon className="w-8 h-8 text-white" />
                </motion.div>
                <h3 className="font-display text-xl font-bold mb-2 group-hover:text-primary transition-colors">
                  {feature.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </GlassCard>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

export default FeaturesSection;
