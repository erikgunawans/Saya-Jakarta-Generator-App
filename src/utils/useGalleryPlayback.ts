import { useEffect, useState } from 'react';

const motionPreference = '(prefers-reduced-motion: reduce)';
type NetworkNavigator = Navigator & { connection?: EventTarget & { saveData?: boolean } };

export function savesData() {
  return (navigator as NetworkNavigator).connection?.saveData === true;
}

export function useGalleryPlayback() {
  const [paused, setPaused] = useState(() => window.matchMedia(motionPreference).matches || savesData());
  const [hidden, setHidden] = useState(() => document.hidden);

  useEffect(() => {
    const motion = window.matchMedia(motionPreference);
    const connection = (navigator as NetworkNavigator).connection;
    const onPreference = () => {
      if (motion.matches || savesData()) setPaused(true);
    };
    const onVisibility = () => setHidden(document.hidden);
    motion.addEventListener('change', onPreference);
    connection?.addEventListener('change', onPreference);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      motion.removeEventListener('change', onPreference);
      connection?.removeEventListener('change', onPreference);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return { paused, setPaused, hidden };
}
