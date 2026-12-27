import { useEffect, useRef, useState } from 'react';

export default function SplashScreen() {
  const [mounted, setMounted] = useState(() => {
    const forceReplay = /[?&]splash=1\b/.test(window.location.search || '');
    try {
      if (!forceReplay && sessionStorage.getItem('bf_splash_seen') === '1') {
        return false;
      }
      sessionStorage.setItem('bf_splash_seen', '1');
    } catch {
      // Ignore storage errors in restricted WebViews.
    }
    return true;
  });

  const [hidden, setHidden] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    if (!mounted) return;
    const video = videoRef.current;
    if (!video) return;

    const isPortraitOrMobile =
      window.innerHeight >= window.innerWidth ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
      Boolean(window.Capacitor);

    video.src = isPortraitOrMobile ? '/splash-mobile.mp4?v=1' : '/splash.mp4?v=3';
    video.style.objectFit = isPortraitOrMobile ? 'cover' : 'contain';
    video.muted = true;
    video.defaultMuted = true;
    video.volume = 0;

    let closed = false;
    let removeTimer = null;
    let metaTimer = null;

    const closeSplash = () => {
      if (closed) return;
      closed = true;
      setHidden(true);
      try {
        video.pause();
      } catch {
        // Ignore pause errors.
      }
      removeTimer = setTimeout(() => setMounted(false), 600);
    };

    const onTimeUpdate = () => {
      if (video.duration && video.currentTime >= video.duration - 0.08) {
        closeSplash();
      }
    };

    const onLoadedMetadata = () => {
      if (video.duration && Number.isFinite(video.duration)) {
        metaTimer = setTimeout(closeSplash, Math.ceil(video.duration * 1000) + 450);
      }
    };

    video.addEventListener('ended', closeSplash, { once: true });
    video.addEventListener('error', closeSplash, { once: true });
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => setTimeout(closeSplash, 300));
    }
    const maxTimer = setTimeout(closeSplash, 5000);

    return () => {
      clearTimeout(maxTimer);
      clearTimeout(metaTimer);
      clearTimeout(removeTimer);
      video.removeEventListener('ended', closeSplash);
      video.removeEventListener('error', closeSplash);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      id="splash-overlay"
      className={`splash-overlay${hidden ? ' is-hidden' : ''}`}
      aria-label="Benzofury FC Intro"
    >
      <video
        ref={videoRef}
        id="splash-video"
        className="splash-video"
        muted
        playsInline
        autoPlay
        preload="auto"
      />
    </div>
  );
}
