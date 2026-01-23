import { useEffect, useState } from "react";

interface AppIntroProps {
  onComplete: () => void;
}

export const AppIntro = ({ onComplete }: AppIntroProps) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      localStorage.setItem("hasSeenIntro", "true");
      setTimeout(onComplete, 400);
    }, 2200); // matches Sanghx timing

    return () => clearTimeout(timer);
  }, [onComplete]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white dark:bg-black transition-colors duration-300">
      <img
        src="/sanghx-logo.png"
        alt="Sanghx"
        className="w-28 h-28 animate-sanghx-intro"
      />
    </div>
  );
};
