import { motion } from "framer-motion";
import { GlassCard } from "../ui/GlassCard";

const categories = [
  { name: "Pizza", emoji: "🍕", color: "from-orange-400 to-red-500" },
  { name: "Burger", emoji: "🍔", color: "from-amber-400 to-orange-500" },
  { name: "Sushi", emoji: "🍣", color: "from-pink-400 to-rose-500" },
  { name: "Indian", emoji: "🍛", color: "from-yellow-400 to-orange-500" },
  { name: "Chinese", emoji: "🥡", color: "from-red-400 to-pink-500" },
  { name: "Dessert", emoji: "🧁", color: "from-purple-400 to-pink-500" },
  { name: "Healthy", emoji: "🥗", color: "from-green-400 to-emerald-500" },
  { name: "Coffee", emoji: "☕", color: "from-amber-600 to-yellow-700" },
];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

const CategoriesSection = () => {
  return (
    <section className="py-16 px-4">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-10"
        >
          <h2 className="font-display text-3xl md:text-4xl font-bold mb-3">
            What's Your <span className="gradient-text">Craving?</span>
          </h2>
          <p className="text-muted-foreground">
            Explore cuisines from around the world
          </p>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="grid grid-cols-4 md:grid-cols-8 gap-4"
        >
          {categories.map((category) => (
            <motion.div key={category.name} variants={item}>
              <GlassCard
                hover
                className="p-4 flex flex-col items-center gap-2 cursor-pointer group"
              >
                <motion.div
                  className={`w-12 h-12 md:w-16 md:h-16 rounded-2xl bg-gradient-to-br ${category.color} flex items-center justify-center text-2xl md:text-3xl shadow-lg`}
                  whileHover={{ scale: 1.1, rotate: 5 }}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  {category.emoji}
                </motion.div>
                <span className="text-xs md:text-sm font-medium text-center">
                  {category.name}
                </span>
              </GlassCard>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

export default CategoriesSection;
