import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DeferredImage } from './DeferredImage';

export const GOLD_ASSEMBLY_VIDEO = '/site/media/sunaar-gold-assembly-flow.mp4';
export const GOLD_ASSEMBLY_MOBILE_VIDEO = '/site/media/sunaar-gold-assembly-flow-mobile.mp4';
export const GOLD_ASSEMBLY_POSTER = '/site/images/sunaar-gold-assembly-start.webp';
export const GOLD_ASSEMBLY_REDUCED_POSTER = '/site/images/sunaar-gold-assembly-complete.webp';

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

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    const video = videoRef.current;
    if (!section || !sticky || !video) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let visibilityObserver: IntersectionObserver | undefined;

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

    if (reducedMotion) {
      section.dataset.flowPhase = 'complete';
      setPhase('complete');
      return () => {
        visibilityObserver?.disconnect();
        document.body.classList.remove('flow-jewellery-visible');
      };
    }

    const directMobileScrub = window.matchMedia('(max-width: 560px)').matches;
    let frameRequest = 0;
    let queued = false;
    let lastFrameTime = 0;
    let targetProgress = 0;
    let renderedProgress = 0;
    let activePhase: AssemblyPhase = 'introduction';
    let mediaRequested = false;
    let mediaObserver: IntersectionObserver | undefined;

    const requestMedia = () => {
      if (mediaRequested) return;
      mediaRequested = true;
      setMediaState('loading');
      video.preload = 'auto';
      video.load();
    };

    const markMediaReady = () => setMediaState('ready');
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

    const sectionProgress = () => {
      const stickyTop = Number.parseFloat(window.getComputedStyle(sticky).top) || 0;
      const travel = Math.max(1, section.offsetHeight - sticky.offsetHeight);
      return clamp((stickyTop - section.getBoundingClientRect().top) / travel);
    };

    const update = (timestamp: number) => {
      queued = false;
      const elapsed = lastFrameTime ? Math.min(64, timestamp - lastFrameTime) : 16;
      lastFrameTime = timestamp;
      targetProgress = sectionProgress();

      const smoothing = 1 - Math.exp(-elapsed / 105);
      renderedProgress = directMobileScrub
        ? targetProgress
        : renderedProgress + (targetProgress - renderedProgress) * smoothing;
      if (Math.abs(targetProgress - renderedProgress) < 0.0003) renderedProgress = targetProgress;

      const progress = renderedProgress;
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
      section.dataset.flowPhase = nextPhase;

      if (nextPhase !== activePhase) {
        activePhase = nextPhase;
        setPhase(nextPhase);
      }

      if (Number.isFinite(video.duration) && video.duration > 0) {
        const targetTime = Math.min(video.duration - 0.04, videoProgress * video.duration);
        if (Math.abs(video.currentTime - targetTime) > 0.04) video.currentTime = targetTime;
      }

      if (Math.abs(targetProgress - renderedProgress) >= 0.0003 && !queued) {
        queued = true;
        frameRequest = window.requestAnimationFrame(update);
      }
    };

    const requestUpdate = () => {
      if (queued) return;
      queued = true;
      frameRequest = window.requestAnimationFrame(update);
    };

    requestUpdate();
    video.addEventListener('loadedmetadata', requestUpdate);
    video.addEventListener('durationchange', requestUpdate);
    video.addEventListener('canplay', markMediaReady);
    video.addEventListener('error', markMediaError);
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);

    return () => {
      window.cancelAnimationFrame(frameRequest);
      mediaObserver?.disconnect();
      visibilityObserver?.disconnect();
      document.body.classList.remove('flow-jewellery-visible');
      video.removeEventListener('loadedmetadata', requestUpdate);
      video.removeEventListener('durationchange', requestUpdate);
      video.removeEventListener('canplay', markMediaReady);
      video.removeEventListener('error', markMediaError);
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', requestUpdate);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="gold-assembly-feature"
      className="flow-jewellery-story"
      data-flow-phase="introduction"
      data-flow-media={mediaState}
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
          <video
            ref={videoRef}
            muted
            playsInline
            preload="none"
            poster={GOLD_ASSEMBLY_POSTER}
            aria-label="Gold jewellery components assembling into a finished antique necklace"
          >
            <source media="(max-width: 720px)" src={GOLD_ASSEMBLY_MOBILE_VIDEO} type="video/mp4" />
            <source src={GOLD_ASSEMBLY_VIDEO} type="video/mp4" />
          </video>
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
