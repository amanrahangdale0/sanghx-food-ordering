import { motion } from "framer-motion";
import { Clock, MapPin, Star, Heart, Leaf } from "lucide-react";
import { GlassCard } from "../ui/GlassCard";
import { useState } from "react";

const restaurants = [
  {
    id: 1,
    name: "The Italian Kitchen",
    cuisine: "Italian • Pizza • Pasta",
    image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=300&fit=crop",
    rating: 4.8,
    reviews: 324,
    deliveryTime: "25-35",
    distance: "1.2 km",
    isVeg: false,
    featured: true,
  },
  {
    id: 2,
    name: "Saffron Spice",
    cuisine: "Indian • Curry • Biryani",
    image: "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=400&h=300&fit=crop",
    rating: 4.6,
    reviews: 256,
    deliveryTime: "30-40",
    distance: "2.1 km",
    isVeg: true,
    featured: true,
  },
  {
    id: 3,
    name: "Tokyo Ramen House",
    cuisine: "Japanese • Ramen • Sushi",
    image: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=400&h=300&fit=crop",
    rating: 4.9,
    reviews: 412,
    deliveryTime: "20-30",
    distance: "0.8 km",
    isVeg: false,
    featured: false,
  },
  {
    id: 4,
    name: "Green Bowl",
    cuisine: "Healthy • Salads • Bowls",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=300&fit=crop",
    rating: 4.7,
    reviews: 189,
    deliveryTime: "15-25",
    distance: "1.5 km",
    isVeg: true,
    featured: false,
  },
  {
    id: 5,
    name: "Burger Republic",
    cuisine: "American • Burgers • Fries",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&h=300&fit=crop",
    rating: 4.5,
    reviews: 298,
    deliveryTime: "20-30",
    distance: "1.8 km",
    isVeg: false,
    featured: true,
  },
  {
    id: 6,
    name: "Dragon Wok",
    cuisine: "Chinese • Noodles • Dim Sum",
    image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?w=400&h=300&fit=crop",
    rating: 4.4,
    reviews: 176,
    deliveryTime: "25-35",
    distance: "2.4 km",
    isVeg: false,
    featured: false,
  },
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
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0 },
};

const RestaurantCard = ({ restaurant }: { restaurant: typeof restaurants[0] }) => {
  const [isLiked, setIsLiked] = useState(false);

  return (
    <motion.div variants={item}>
      <GlassCard hover className="overflow-hidden group">
        {/* Image Container */}
        <div className="relative h-48 overflow-hidden">
          <motion.img
            src={restaurant.image}
            alt={restaurant.name}
            className="w-full h-full object-cover"
            whileHover={{ scale: 1.1 }}
            transition={{ duration: 0.4 }}
          />
          
          {/* Overlay Gradient */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          
          {/* Featured Badge */}
          {restaurant.featured && (
            <motion.div
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              className="absolute top-3 left-3 px-3 py-1 rounded-full gradient-bg text-xs font-semibold text-primary-foreground"
            >
              Featured
            </motion.div>
          )}

          {/* Like Button */}
          <motion.button
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsLiked(!isLiked)}
          >
            <Heart
              className={`w-5 h-5 transition-colors ${
                isLiked ? "fill-red-500 text-red-500" : "text-white"
              }`}
            />
          </motion.button>

          {/* Delivery Time */}
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-medium">
            <Clock className="w-3.5 h-3.5" />
            <span>{restaurant.deliveryTime} min</span>
          </div>

          {/* Veg Badge */}
          {restaurant.isVeg && (
            <div className="absolute bottom-3 right-3 w-7 h-7 rounded-full bg-green-500 flex items-center justify-center">
              <Leaf className="w-4 h-4 text-white" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4">
          <div className="flex items-start justify-between gap-2 mb-2">
            <h3 className="font-display text-lg font-bold group-hover:text-primary transition-colors">
              {restaurant.name}
            </h3>
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-green-500/10 text-green-600 shrink-0">
              <Star className="w-3.5 h-3.5 fill-current" />
              <span className="text-sm font-semibold">{restaurant.rating}</span>
            </div>
          </div>

          <p className="text-sm text-muted-foreground mb-3">
            {restaurant.cuisine}
          </p>

          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{restaurant.distance}</span>
            </div>
            <div className="flex items-center gap-1">
              <span>{restaurant.reviews} reviews</span>
            </div>
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
};

const RestaurantsSection = () => {
  return (
    <section className="py-16 px-4 bg-muted/30">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
        >
          <div>
            <h2 className="font-display text-3xl md:text-4xl font-bold mb-2">
              Popular <span className="gradient-text">Restaurants</span>
            </h2>
            <p className="text-muted-foreground">
              Top-rated restaurants near you
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {["All", "Rating 4.5+", "Fast Delivery", "Pure Veg"].map((filter, idx) => (
              <motion.button
                key={filter}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                  idx === 0
                    ? "gradient-bg text-primary-foreground shadow-glow"
                    : "bg-background border border-border hover:border-primary hover:text-primary"
                }`}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                {filter}
              </motion.button>
            ))}
          </div>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {restaurants.map((restaurant) => (
            <RestaurantCard key={restaurant.id} restaurant={restaurant} />
          ))}
        </motion.div>

        {/* Load More */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mt-10"
        >
          <motion.button
            className="px-8 py-3 rounded-2xl border-2 border-primary text-primary font-semibold hover:bg-primary hover:text-primary-foreground transition-all"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            View All Restaurants
          </motion.button>
        </motion.div>
      </div>
    </section>
  );
};

export default RestaurantsSection;
