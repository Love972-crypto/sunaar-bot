import { useState } from 'react';
import { SunaarBrand } from './SunaarBrand';

type SunaarIntroProps = {
  leaving?: boolean;
  overlay?: boolean;
};

export function SunaarIntro({ leaving = false, overlay = false }: SunaarIntroProps) {
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <div
      className={`sunaar-intro${overlay ? ' is-overlay' : ''}${leaving ? ' is-leaving' : ''}${videoFailed ? ' is-video-failed' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Opening Sunaar The Jeweller"
    >
      <div className="sunaar-intro-media" aria-hidden="true">
        {!videoFailed ? (
          <video
            className="sunaar-intro-video"
            src="/site/video/brand/sunaar-opening.mp4"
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
