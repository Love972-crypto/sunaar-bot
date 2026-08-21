import { useEffect, useRef } from 'react';
import { ArrowRight, Instagram, MapPin, PlayCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMotionRuntime } from './motion/MotionRuntime';
import './videoTestimonials.css';

export const videoCustomerStories = [
  {
    id: 'story-01',
    title: 'A visit, remembered.',
    description: 'A customer shares her experience inside a Sunaar showroom, in her own words.',
    video: '/site/video/testimonials/story-01.mp4',
    poster: '/site/video/testimonials/story-01-poster.webp',
    duration: '00:40'
  },
  {
    id: 'story-02',
    title: 'A choice made with confidence.',
    description: 'A first-hand customer account, shared alongside the jewellery she explored.',
    video: '/site/video/testimonials/story-02.mp4',
    poster: '/site/video/testimonials/story-02-poster.webp',
    duration: '00:24'
  },
  {
    id: 'story-03',
    title: 'A showroom story, first-hand.',
    description: 'A customer reflects on his Sunaar showroom visit and jewellery experience.',
    video: '/site/video/testimonials/story-03.mp4',
    poster: '/site/video/testimonials/story-03-poster.webp',
    duration: '00:19'
  }
] as const;

const OFFICIAL_HIGHLIGHT_URL = 'https://www.instagram.com/stories/highlights/18449417782139955/';

type VideoStoryProps = {
  story: (typeof videoCustomerStories)[number];
  index: number;
  featured?: boolean;
  registerVideo: (index: number, element: HTMLVideoElement | null) => void;
  onPlay: (index: number) => void;
};

function VideoStory({ story, index, featured = false, registerVideo, onPlay }: VideoStoryProps) {
  return (
    <article className={`video-customer-story${featured ? ' is-featured' : ''}`} data-reveal>
      <div className="video-customer-media">
        <video
          ref={(element) => registerVideo(index, element)}
          controls
          muted={featured}
          playsInline
          preload="metadata"
          poster={story.poster}
          onPlay={() => onPlay(index)}
          aria-label={`${story.title} Official Sunaar customer video testimonial`}
        >
          <source src={story.video} type="video/mp4" />
          Your browser does not support embedded video.
        </video>
        <span className="video-customer-number" aria-hidden="true">
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className="video-customer-duration" aria-hidden="true">{story.duration}</span>
      </div>
      <div className="video-customer-copy">
        <p><PlayCircle size={14} aria-hidden="true" /> Official customer video</p>
        <h2>{story.title}</h2>
        <span>{story.description}</span>
      </div>
    </article>
  );
}

export default function VideoTestimonialsPage() {
  const { tier } = useMotionRuntime();
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const featuredAutoPlayedRef = useRef(false);

  const registerVideo = (index: number, element: HTMLVideoElement | null) => {
    videoRefs.current[index] = element;
  };

  const handlePlay = (activeIndex: number) => {
    videoRefs.current.forEach((video, index) => {
      if (index !== activeIndex && video && !video.paused) video.pause();
    });
  };

  useEffect(() => {
    const featuredVideo = videoRefs.current[0];
    if (!featuredVideo || !('IntersectionObserver' in window)) return;
    if (tier === 'lite' || tier === 'reduced') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;

        if (entry.isIntersecting && !featuredAutoPlayedRef.current) {
          featuredVideo.muted = true;
          void featuredVideo.play()
            .then(() => {
              featuredAutoPlayedRef.current = true;
            })
            .catch(() => {
              // Native controls remain available if the browser blocks autoplay.
            });
          return;
        }

        if (!entry.isIntersecting && !featuredVideo.paused) featuredVideo.pause();
      },
      { threshold: 0.62 }
    );

    observer.observe(featuredVideo);
    return () => observer.disconnect();
  }, [tier]);

  return (
    <div className="video-testimonials-page">
      <section className="video-testimonials-opening" aria-labelledby="video-testimonials-title">
        <div className="video-testimonials-opening-copy" data-text-reveal>
          <p className="section-kicker">Official video testimonials</p>
          <span className="text-motion-line" aria-hidden="true" />
          <h1 id="video-testimonials-title">Sunaar Customer Stories</h1>
          <p>
            Real showroom moments, shared by customers in their own voices. Press play when you are ready to hear each story.
          </p>
          <a href={OFFICIAL_HIGHLIGHT_URL} target="_blank" rel="noreferrer" className="video-testimonials-source-link">
            <Instagram size={17} aria-hidden="true" /> View the official Happy Clients archive
          </a>
        </div>

        <div className="video-testimonials-opening-story">
          <VideoStory
            story={videoCustomerStories[0]}
            index={0}
            featured
            registerVideo={registerVideo}
            onPlay={handlePlay}
          />
        </div>
      </section>

      <section className="video-testimonials-gallery" aria-label="More Sunaar customer video testimonials">
        <header data-reveal>
          <div>
            <p className="section-kicker">More voices</p>
            <h2>Every visit has its own reason to be remembered.</h2>
          </div>
          <p>These clips are preserved locally for reliable playback and originate from Sunaar&apos;s official customer-story archive.</p>
        </header>

        <div className="video-testimonials-grid">
          {videoCustomerStories.slice(1).map((story, offset) => (
            <VideoStory
              key={story.id}
              story={story}
              index={offset + 1}
              registerVideo={registerVideo}
              onPlay={handlePlay}
            />
          ))}
        </div>
      </section>

      <section className="video-testimonials-proof" data-reveal>
        <div className="video-testimonials-proof-mark" aria-hidden="true">
          <ShieldCheck />
        </div>
        <div>
          <p className="section-kicker">From story to showroom</p>
          <h2>Experience Sunaar in person.</h2>
          <p>Explore verified showroom locations, then speak with the team about the jewellery that feels right for you.</p>
        </div>
        <div className="video-testimonials-actions">
          <Link to="/stores" className="button-light">
            <MapPin size={17} aria-hidden="true" /> Find a showroom
          </Link>
          <Link to="/contact" className="button-outline-light">
            Request a callback <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
