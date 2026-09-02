import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DeferredImage } from './DeferredImage';
import { GOLD_ASSEMBLY_MEDIA, selectGoldAssemblyVideo } from './media/adaptiveMedia';
import { useMotionRuntime } from './motion/MotionRuntime';

export const GOLD_ASSEMBLY_MASTER_VIDEO = GOLD_ASSEMBLY_MEDIA.master;
export const GOLD_ASSEMBLY_VIDEO = GOLD_ASSEMBLY_MEDIA.desktopScrub;
export const GOLD_ASSEMBLY_MOBILE_VIDEO = GOLD_ASSEMBLY_MEDIA.mobileScrub;
export const GOLD_ASSEMBLY_POSTER = GOLD_ASSEMBLY_MEDIA.poster;
export const GOLD_ASSEMBLY_REDUCED_POSTER = GOLD_ASSEMBLY_MEDIA.reducedPoster;

type AssemblyPhase = 'introduction' | 'assembly' | 'complete';
type AssemblyMediaState = 'waiting' | 'loading' | 'ready' | 'error';

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const range = (value: number, start: number, end: number) => clamp((value - start) / (end - start));

export function GoldAssemblyFeature() {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<AssemblyPhase>('introduction');
  const [mediaState, setMediaState] = useState<AssemblyMediaState>('waiting');
  const { tier, coarsePointer } = useMotionRuntime();
  const videoSource = selectGoldAssemblyVideo(tier, coarsePointer);
  const staticMode = videoSource === null;
  const playbackMode = false;

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;

    let activePhase: AssemblyPhase = 'introduction';
    let visibilityObserver: IntersectionObserver | undefined;

    const applyProgress = (rawProgress: number) => {
      const progress = clamp(rawProgress);
      const videoProgress = range(progress, 0.05, 0.93);
      const introExit = range(progress, 0.1, 0.28);
      const finalEntry = range(progress, 0.72, 0.91);
      const nextPhase: AssemblyPhase = progress < 0.24
        ? 'introduction'
        : progress < 0.82
          ? 'assembly'
          : 'complete';

      section.style.setProperty('--flow-progress', progress.toFixed(4));
      section.style.setProperty('--flow-video-scale', (1.035 - videoProgress * 0.035).toFixed(4));
      section.style.setProperty('--flow-shade-opacity', (0.44 - videoProgress * 0.38 + finalEntry * 0.12).toFixed(4));
      section.style.setProperty('--flow-intro-opacity', (1 - introExit).toFixed(4));
      section.style.setProperty('--flow-intro-y', `${(-24 * introExit).toFixed(2)}px`);
      section.style.setProperty('--flow-final-opacity', finalEntry.toFixed(4));
      section.style.setProperty('--flow-final-y', `${(28 * (1 - finalEntry)).toFixed(2)}px`);
      if (nextPhase !== activePhase) {
        activePhase = nextPhase;
        section.dataset.flowPhase = nextPhase;
        setPhase(nextPhase);
      }
    };

    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          document.body.classList.toggle(
            'flow-jewellery-visible',
            Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.08)
          );
        },
        { threshold: [0, 0.08, 0.24] }
      );
      visibilityObserver.observe(section);
    }

    if (staticMode) {
      setMediaState('waiting');
      applyProgress(1);
      return () => {
        visibilityObserver?.disconnect();
        document.body.classList.remove('flow-jewellery-visible');
      };
    }

    const video = videoRef.current;
    if (!video) return;
    setMediaState('waiting');
    applyProgress(0);

    let mediaRequested = false;
    let mediaObserver: IntersectionObserver | undefined;
    let playbackObserver: IntersectionObserver | undefined;
    let playbackVisible = false;

    const requestMedia = () => {
      if (mediaRequested) return;
      mediaRequested = true;
      setMediaState('loading');
      video.preload = 'auto';
      video.load();
    };

    const playIfVisible = () => {
      if (!playbackMode || !playbackVisible || video.ended) return;
      void video.play().catch(() => undefined);
    };
    const markMediaReady = () => {
      setMediaState('ready');
      playIfVisible();
    };
    const markMediaError = () => setMediaState('error');

    if ('IntersectionObserver' in window) {
      mediaObserver = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          requestMedia();
          mediaObserver?.disconnect();
        },
        { rootMargin: '900px 0px', threshold: 0 }
      );
      mediaObserver.observe(section);
    } else {
      requestMedia();
    }

    if (playbackMode) {
      const syncPlayback = () => {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8;
        applyProgress(video.ended ? 1 : video.currentTime / duration);
      };
      const handleEnded = () => applyProgress(1);

      if ('IntersectionObserver' in window) {
        playbackObserver = new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            playbackVisible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.12);
            if (playbackVisible) {
              requestMedia();
              playIfVisible();
            } else {
              video.pause();
            }
          },
          { threshold: [0, 0.12, 0.45] }
        );
        playbackObserver.observe(section);
      } else {
        playbackVisible = true;
        requestMedia();
        playIfVisible();
      }

      video.addEventListener('loadedmetadata', syncPlayback);
      video.addEventListener('timeupdate', syncPlayback);
      video.addEventListener('ended', handleEnded);
      video.addEventListener('canplay', markMediaReady);
      video.addEventListener('error', markMediaError);
      if (video.readyState >= 2) markMediaReady();

      return () => {
        video.pause();
        mediaObserver?.disconnect();
        playbackObserver?.disconnect();
        visibilityObserver?.disconnect();
        document.body.classList.remove('flow-jewellery-visible');
        video.removeEventListener('loadedmetadata', syncPlayback);
        video.removeEventListener('timeupdate', syncPlayback);
        video.removeEventListener('ended', handleEnded);
        video.removeEventListener('canplay', markMediaReady);
        video.removeEventListener('error', markMediaError);
      };
    }

    const progressState = { value: 0 };
    let targetVideoTime = 0;
    const writeTargetVideoTime = () => {
      if (video.seeking || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const boundedTarget = Math.min(video.duration - 0.04, Math.max(0, targetVideoTime));
      if (Math.abs(video.currentTime - boundedTarget) > 0.035) video.currentTime = boundedTarget;
    };
    const syncScrubFrame = () => {
      const progress = clamp(progressState.value);
      const videoProgress = range(progress, 0.05, 0.93);
      applyProgress(progress);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        targetVideoTime = videoProgress * video.duration;
        writeTargetVideoTime();
      }
    };
    const bounds = () => {
      const stickyTop = Number.parseFloat(window.getComputedStyle(sticky).top) || 0;
      const travel = Math.max(1, section.offsetHeight - sticky.offsetHeight);
      return { stickyTop, travel };
    };
    const scrubTween = gsap.to(progressState, {
      value: 1,
      ease: 'none',
      onUpdate: syncScrubFrame,
      scrollTrigger: {
        trigger: section,
        start: () => `top top+=${bounds().stickyTop}`,
        end: () => `+=${bounds().travel}`,
        scrub: true,
        invalidateOnRefresh: true,
        onEnter: requestMedia,
        onEnterBack: requestMedia
      }
    });

    video.pause();
    syncScrubFrame();
    video.addEventListener('loadedmetadata', syncScrubFrame);
    video.addEventListener('durationchange', syncScrubFrame);
    video.addEventListener('seeked', writeTargetVideoTime);
    video.addEventListener('canplay', markMediaReady);
    video.addEventListener('error', markMediaError);

    return () => {
      scrubTween.scrollTrigger?.kill();
      scrubTween.kill();
      mediaObserver?.disconnect();
      visibilityObserver?.disconnect();
      document.body.classList.remove('flow-jewellery-visible');
      video.removeEventListener('loadedmetadata', syncScrubFrame);
      video.removeEventListener('durationchange', syncScrubFrame);
      video.removeEventListener('seeked', writeTargetVideoTime);
      video.removeEventListener('canplay', markMediaReady);
      video.removeEventListener('error', markMediaError);
    };
  }, [playbackMode, staticMode, videoSource]);

  return (
    <section
      ref={sectionRef}
      id="gold-assembly-feature"
      className="flow-jewellery-story"
      data-flow-phase="introduction"
      data-flow-media={mediaState}
      data-flow-mode={staticMode ? 'static' : playbackMode ? 'playback' : 'scrub'}
      aria-labelledby="gold-assembly-heading"
    >
      <div ref={stickyRef} className="flow-jewellery-sticky">
        <div className="flow-jewellery-media" aria-hidden="true">
          <DeferredImage
            className="flow-jewellery-start-poster"
            src={GOLD_ASSEMBLY_POSTER}
            width={1280}
            height={720}
            alt=""
            rootMargin="900px 0px"
          />
          <DeferredImage
            className="flow-jewellery-complete-poster"
            src={GOLD_ASSEMBLY_REDUCED_POSTER}
            width={1280}
            height={720}
            alt=""
            rootMargin="900px 0px"
          />
          {videoSource ? (
            <video
              key={videoSource}
              ref={videoRef}
              src={videoSource}
              muted
              playsInline
              preload="none"
              poster={GOLD_ASSEMBLY_POSTER}
              aria-label="Gold jewellery components assembling into a finished antique necklace"
            />
          ) : null}
          <span className="flow-jewellery-shade" aria-hidden="true" />
        </div>

        <div className="flow-jewellery-copy flow-jewellery-copy--intro" aria-hidden={phase === 'complete'}>
          <p className="section-kicker">Antique artistry / Scroll to assemble</p>
          <h2 id="gold-assembly-heading">Every detail finds its place.</h2>
          <p>Individual gold motifs move into one considered composition, revealing the balance behind the ornament.</p>
        </div>

        <div className="flow-jewellery-copy flow-jewellery-copy--final" aria-hidden={phase !== 'complete'}>
          <p className="section-kicker">The final composition</p>
          <h2>Many details. One signature.</h2>
          <p>Explore statement jewellery and confirm the exact design at your preferred Sunaar showroom.</p>
          <Link to="/collections/kundan-glory" tabIndex={phase === 'complete' ? 0 : -1}>
            Explore Kundan Glory <ArrowRight size={16} />
          </Link>
          <small>AI-generated editorial motion. Exact design availability and the final quote are showroom-confirmed.</small>
        </div>

        <span className="flow-jewellery-index" aria-hidden="true">03 / CRAFT IN MOTION</span>
        <div className="flow-jewellery-progress" aria-hidden="true">
          <span>Scroll to assemble</span>
          <b><i /></b>
        </div>
      </div>
    </section>
  );
}
