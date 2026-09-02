import { useEffect, useRef, useState } from 'react';
import { SunaarBrand } from './SunaarBrand';

type SunaarIntroProps = {
  desktopLogoReveal?: boolean;
  leaving?: boolean;
  overlay?: boolean;
};

export function SunaarIntro({ desktopLogoReveal = false, leaving = false, overlay = false }: SunaarIntroProps) {
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoFailed) return;

    const video = videoRef.current;
    if (!video) return;

    let active = true;
    let started = !video.paused && video.currentTime > 0;
    let fallbackTimer = 0;

    const showFallback = () => {
      if (active && !started) setVideoFailed(true);
    };
    const handlePlaying = () => {
      started = true;
      window.clearTimeout(fallbackTimer);
    };

    video.addEventListener('playing', handlePlaying);
    const playback = video.play();
    if (playback) void playback.catch(showFallback);

    fallbackTimer = window.setTimeout(() => {
      if (video.paused || video.currentTime <= 0.05) showFallback();
    }, 800);

    return () => {
      active = false;
      window.clearTimeout(fallbackTimer);
      video.removeEventListener('playing', handlePlaying);
    };
  }, [videoFailed]);

  return (
    <div
      className={`sunaar-intro${overlay ? ' is-overlay' : ''}${desktopLogoReveal ? ' is-desktop-logo-reveal' : ''}${leaving ? ' is-leaving' : ''}${videoFailed ? ' is-video-failed' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Opening Sunaar The Jeweller"
    >
      <div className="sunaar-intro-media" aria-hidden="true">
        {!videoFailed ? (
          <video
            ref={videoRef}
            className="sunaar-intro-video"
            src={
              desktopLogoReveal
                ? '/site/video/brand/sunaar-logo-reveal-desktop.mp4'
                : '/site/video/brand/sunaar-opening.mp4'
            }
            autoPlay
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            onError={() => setVideoFailed(true)}
          />
        ) : null}
      </div>
      <div className="sunaar-intro-brand">
        <SunaarBrand className="is-intro" />
      </div>
      <span className="sr-only">Preparing the Sunaar experience</span>
    </div>
  );
}
