import { motion } from "framer-motion";
import { Instagram, Mail, Phone, MapPin } from "lucide-react";
import { Link } from "react-router-dom";

const Footer = () => {
  const quickLinks = [
    { name: "Home", to: "/" },
    { name: "Browse Restaurants", to: "/restaurants" },
    { name: "Customer Login", to: "/auth" },
    { name: "Restaurant Partner Login", to: "/auth?role=restaurant" },
    { name: "Delivery Partner Login", to: "/auth?role=delivery" },
  ];

  const companyLinks = [
    { name: "About SANGHX", to: "/about" },
    { name: "Our Vision", to: "/vision" },
    { name: "How SANGHX Works", to: "/how-it-works" },
    { name: "Careers", to: "/careers" },
    { name: "Contact Us", to: "/contact" },
  ];

  const legalLinks = [
    { name: "Terms & Conditions", to: "/legal/terms" },
    { name: "Privacy & Data", to: "/legal/privacy" },
    { name: "Safety & Trust", to: "/legal/safety" },
  ];

  const socialLinks = [
    {
      name: "Instagram",
      href: "https://www.instagram.com/_sanghx",
      icon: Instagram,
    },
  ];

  return (
    <footer className="bg-foreground text-background pt-14 pb-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-8 mb-10">
          <div className="sm:col-span-2 lg:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-background flex items-center justify-center overflow-hidden">
                <img
                  src="/sanghx-logo.png"
                  alt="SANGHX logo"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="font-display text-xl font-bold leading-tight">
                  SANGHX
                </p>
                <p className="text-xs md:text-sm text-background/70">
                  Simple. Fast. Reliable food ordering built by real students for
                  real neighborhoods.
                </p>
              </div>
            </div>
            <p className="text-sm text-background/80 max-w-md">
              SANGHX brings your favorite local kitchens a swipe closer. No
              drama, no noise, just quick ordering and clear tracking from
              checkout to doorstep.
            </p>
            <p className="text-sm font-semibold text-background">
              SANGHX = Speed + Quality + Trust + Brotherhood
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold mb-4 tracking-wide">
              Quick Links
            </h4>
            <ul className="space-y-2">
              {quickLinks.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.to}
                    className="text-sm text-background/70 hover:text-primary transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold mb-4 tracking-wide">
              Company
            </h4>
            <ul className="space-y-2">
              {companyLinks.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.to}
                    className="text-sm text-background/70 hover:text-primary transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold mb-4 tracking-wide">
              Legal & Trust
            </h4>
            <ul className="space-y-2">
              {legalLinks.map((link) => (
                <li key={link.name}>
                  <Link
                    to={link.to}
                    className="text-sm text-background/70 hover:text-primary transition-colors"
                  >
                    {link.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold mb-4 tracking-wide">
              Contact
            </h4>
            <ul className="space-y-3">
              <li>
                <a
                  href="mailto:support@sanghx.app"
                  className="flex items-center gap-2 text-sm text-background/80 hover:text-primary transition-colors"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background/5 border border-background/10 shadow-sm">
                    <Mail className="w-4 h-4 text-primary" />
                  </span>
                  <span>support@sanghx.app</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+919322586177"
                  className="flex items-center gap-2 text-sm text-background/80 hover:text-primary transition-colors"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background/5 border border-background/10 shadow-sm">
                    <Phone className="w-4 h-4 text-primary" />
                  </span>
                  <span>+91 9322586177</span>
                </a>
              </li>
              <li className="flex items-start gap-2 text-sm text-background/80">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-background/5 border border-background/10 shadow-sm">
                  <MapPin className="w-4 h-4 text-primary" />
                </span>
                <span>Nagzira Road, Sakoli, Bhandara, 441802</span>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-semibold mb-4 tracking-wide">
              Social
            </h4>
            <div className="flex gap-3">
              {socialLinks.map((social) => (
                <motion.a
                  key={social.name}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  className="w-10 h-10 rounded-xl bg-background/10 flex items-center justify-center hover:bg-primary/90 transition-colors"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <social.icon className="w-5 h-5" />
                </motion.a>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-background/10">
          <div className="w-full rounded-2xl bg-background/5 px-4 py-3">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 text-xs md:text-sm text-background/60">
              <div className="flex flex-col gap-1 text-center md:text-left">
                <span>© 2026 SANGHX. All rights reserved.</span>
                <span>Made with ❤️ in India</span>
              </div>
              <div className="flex flex-col gap-1 text-center md:text-right">
                <span>Built &amp; maintained by Aman Rahangdale</span>
                <a
                  href="https://www.linkedin.com/in/aman-rahangdale-58114929b"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1 text-background/70 hover:text-primary hover:underline transition-colors"
                >
                  <span>Connect on LinkedIn →</span>
                  <span className="font-medium">Aman Rahangdale</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
