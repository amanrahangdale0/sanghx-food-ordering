import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AppIntroProps {
  onComplete: () => void;
}

export const AppIntro: React.FC<AppIntroProps> = ({ onComplete }) => {
  const [canSkip, setCanSkip] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // Show skip button after 1.5s
    const timer = setTimeout(() => {
      setCanSkip(true);
    }, 1500);

    return () => clearTimeout(timer);
  }, []);

  const handleVideoEnd = () => {
    // Haptics if available (Android/PWA enhancement)
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(10);
      } catch (e) {
        // Ignore vibration errors
      }
    }
    onComplete();
  };

  const handleError = () => {
    console.error("Intro video failed to load or play");
    // Fallback immediately to avoid blocking the app
    onComplete();
  };

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
      className="fixed inset-0 z-[9999] bg-primary flex items-center justify-center overflow-hidden"
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        preload="auto"
        className="w-full h-full object-cover"
        onEnded={handleVideoEnd}
        onError={handleError}
      >
        <source src="/intro/sanghx-intro.mp4" type="video/mp4" />
        Your browser does not support the video tag.
      </video>

      <AnimatePresence>
        {canSkip && (
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={onComplete}
            className="absolute bottom-8 right-8 px-5 py-2 bg-black/20 backdrop-blur-md text-white rounded-full text-sm font-medium hover:bg-black/30 transition-colors z-50 border border-white/10"
          >
            Skip
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
