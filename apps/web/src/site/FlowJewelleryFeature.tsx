import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMotionRuntime } from './motion/MotionRuntime';

type JewelleryChapter = {
  id: string;
  eyebrow: string;
  shortTitle: string;
  title: string;
  description: string;
  imageAvif: string;
  imageWebp: string;
  imageAlt: string;
};

export const FLOW_JEWELLERY_CHAPTERS: JewelleryChapter[] = [
  {
    id: 'sculpted-collar',
    eyebrow: '01 / Architecture',
    shortTitle: 'Sculpted collar',
    title: 'A crescent built line by line.',
    description:
      'Leaf relief, pearl drops and precise symmetry turn a broad antique collar into a composition that still feels balanced.',
    imageAvif: '/assets/cinematic/stills/set-01-collar-828.avif',
    imageWebp: '/assets/cinematic/stills/set-01-collar-828.webp',
    imageAlt: 'Antique gold collar necklace with pearl drops and matching ornaments',
  },
  {
    id: 'temple-centrepiece',
    eyebrow: '02 / Devotion',
    shortTitle: 'Temple centrepiece',
    title: 'The story begins at the centre.',
    description:
      'A sculpted temple motif anchors layers of gold, ruby colour and pearl detailing in a ceremonial statement set.',
    imageAvif: '/assets/cinematic/stills/set-02-lakshmi-828.avif',
    imageWebp: '/assets/cinematic/stills/set-02-lakshmi-828.webp',
    imageAlt: 'Elaborate temple gold necklace set with ruby colour beads and matching earrings',
  },
  {
    id: 'peacock-long-set',
    eyebrow: '03 / Symmetry',
    shortTitle: 'Peacock long set',
    title: 'Movement held in symmetry.',
    description:
      'Peacock forms travel down a long silhouette before meeting a richly carved pendant and measured pearl accents.',
    imageAvif: '/assets/cinematic/stills/set-03-peacock-828.avif',
    imageWebp: '/assets/cinematic/stills/set-03-peacock-828.webp',
    imageAlt: 'Long antique gold peacock necklace with carved pendant and matching earrings',
  },
  {
    id: 'iconic-pendant',
    eyebrow: '04 / Iconography',
    shortTitle: 'Iconic pendant',
    title: 'An heirloom, framed like art.',
    description:
      'Deep ruby texture, green drops and sculpted gold create a pendant composition designed to hold attention from every distance.',
    imageAvif: '/assets/cinematic/stills/set-04-pendant-828.avif',
    imageWebp: '/assets/cinematic/stills/set-04-pendant-828.webp',
    imageAlt: 'Temple-inspired gold pendant set with deep ruby and green bead details',
  },
  {
    id: 'statement-ensemble',
    eyebrow: '05 / Finale',
    shortTitle: 'Statement ensemble',
    title: 'The final detail changes the look.',
    description:
      'Bold floral geometry and saturated beadwork bring antique craft into a confident, occasion-ready finishing piece.',
    imageAvif: '/assets/cinematic/stills/set-05-kalash-828.avif',
    imageWebp: '/assets/cinematic/stills/set-05-kalash-828.webp',
    imageAlt: 'Statement antique gold ornament set with ruby colour and green bead details',
  },
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export const jewelleryChapterIndexForProgress = (
  progress: number,
  chapterCount = FLOW_JEWELLERY_CHAPTERS.length
) => {
  if (chapterCount <= 1) return 0;
  const chapterPosition = Math.min(chapterCount - 0.0001, clamp(progress) * chapterCount);
  return Math.floor(chapterPosition);
};

export function FlowJewelleryFeature() {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const { tier } = useMotionRuntime();

  useGSAP(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;

    let visibilityObserver: IntersectionObserver | undefined;
    let currentChapter = 0;
    section.dataset.activeChapter = FLOW_JEWELLERY_CHAPTERS[0]?.id ?? '';

    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          document.body.classList.toggle(
            'heritage-editorial-visible',
            Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.08)
          );
        },
        { threshold: [0, 0.08, 0.24] }
      );
      visibilityObserver.observe(section);
    }

    const applyProgress = (rawProgress: number) => {
      const progress = clamp(rawProgress);
      const chapterPosition = Math.min(
        FLOW_JEWELLERY_CHAPTERS.length - 0.0001,
        progress * FLOW_JEWELLERY_CHAPTERS.length
      );
      const nextChapter = jewelleryChapterIndexForProgress(progress);
      const localProgress = chapterPosition - nextChapter;

      section.style.setProperty('--heritage-progress', progress.toFixed(4));
      section.style.setProperty('--heritage-local-progress', localProgress.toFixed(4));
      section.style.setProperty('--heritage-image-drift', `${((0.5 - localProgress) * 14).toFixed(2)}px`);
      section.style.setProperty('--heritage-guide-primary', (0.25 + localProgress * 0.75).toFixed(4));
      section.style.setProperty('--heritage-guide-secondary', (0.48 + localProgress * 0.35).toFixed(4));
      section.style.setProperty('--heritage-guide-tertiary', (0.68 + localProgress * 0.22).toFixed(4));
      if (nextChapter !== currentChapter) {
        currentChapter = nextChapter;
        section.dataset.activeChapter = FLOW_JEWELLERY_CHAPTERS[nextChapter]?.id ?? FLOW_JEWELLERY_CHAPTERS[0]?.id ?? '';
        setActiveChapter(nextChapter);
      }
    };

    const bounds = () => {
      const stickyTop = Number.parseFloat(window.getComputedStyle(sticky).top) || 0;
      const travel = Math.max(1, section.offsetHeight - sticky.offsetHeight);
      return { stickyTop, travel };
    };
    const state = { progress: 0 };
    const scrub = true;

    applyProgress(0);
    const progressTween = gsap.to(state, {
      progress: 1,
      ease: 'none',
      onUpdate: () => applyProgress(state.progress),
      scrollTrigger: {
        trigger: section,
        start: () => `top top+=${bounds().stickyTop}`,
        end: () => `+=${bounds().travel}`,
        scrub,
        invalidateOnRefresh: true
      }
    });

    return () => {
      progressTween.scrollTrigger?.kill();
      progressTween.kill();
      visibilityObserver?.disconnect();
      document.body.classList.remove('heritage-editorial-visible');
    };
  }, { scope: sectionRef, dependencies: [tier], revertOnUpdate: true });

  const jumpToChapter = (index: number) => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;

    const stickyTop = Number.parseFloat(window.getComputedStyle(sticky).top) || 0;
    const travel = Math.max(1, section.offsetHeight - sticky.offsetHeight);
    const sectionTop = window.scrollY + section.getBoundingClientRect().top - stickyTop;
    const targetProgress = (index + 0.18) / FLOW_JEWELLERY_CHAPTERS.length;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: sectionTop + travel * targetProgress,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <section
      ref={sectionRef}
      id="antique-motion-feature"
      className="heritage-editorial-story"
      data-active-chapter={FLOW_JEWELLERY_CHAPTERS[0]?.id ?? ''}
      aria-labelledby="heritage-editorial-heading"
    >
      <div ref={stickyRef} className="heritage-editorial-sticky">
        <h2 id="heritage-editorial-heading" className="visually-hidden">Antique jewellery, studied in five forms</h2>
        <div className="heritage-product-stage">
          <div className="heritage-stage-heading">
            <span>Sunaar / Antique forms</span>
            <strong>{String(activeChapter + 1).padStart(2, '0')}</strong>
          </div>

          <div className="heritage-product-stack">
            {FLOW_JEWELLERY_CHAPTERS.map((chapter, index) => {
              const position = index === activeChapter ? 'is-active' : index < activeChapter ? 'is-before' : 'is-after';
              return (
                <figure
                  key={chapter.id}
                  className={`heritage-product-frame ${position}`}
                  aria-hidden={index !== activeChapter}
                >
                  <picture>
                    <source srcSet={chapter.imageAvif} type="image/avif" />
                    <img
                      src={chapter.imageWebp}
                      width={828}
                      height={1034}
                      loading="lazy"
                      decoding="async"
                      alt={index === activeChapter ? chapter.imageAlt : ''}
                    />
                  </picture>
                  <figcaption>{chapter.shortTitle}</figcaption>
                </figure>
              );
            })}
          </div>

          <div className="heritage-guide-lines" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </div>

        <div className="heritage-copy-stage">
          <div className="heritage-copy-stack">
            {FLOW_JEWELLERY_CHAPTERS.map((chapter, index) => {
              const position = index === activeChapter ? 'is-active' : index < activeChapter ? 'is-before' : 'is-after';
              return (
                <article
                  key={chapter.id}
                  className={`heritage-copy-chapter ${position}`}
                  aria-hidden={index !== activeChapter}
                >
                  <p>{chapter.eyebrow}</p>
                  <h2>{chapter.title}</h2>
                  <div className="heritage-copy-rule" aria-hidden="true"><span /></div>
                  <p className="heritage-copy-description">{chapter.description}</p>
                  <Link to="/collections/kundan-glory" tabIndex={index === activeChapter ? 0 : -1}>
                    Explore antique artistry <ArrowRight size={17} />
                  </Link>
                </article>
              );
            })}
          </div>

          <nav className="heritage-chapter-rail" aria-label="Antique jewellery chapters">
            {FLOW_JEWELLERY_CHAPTERS.map((chapter, index) => (
              <button
                key={chapter.id}
                type="button"
                className={index === activeChapter ? 'is-active' : ''}
                onClick={() => jumpToChapter(index)}
                aria-current={index === activeChapter ? 'step' : undefined}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                <i aria-hidden="true" />
                <strong>{chapter.shortTitle}</strong>
              </button>
            ))}
          </nav>

          <p className="heritage-availability-note">
            Editorial design reference. Exact Sunaar design availability and final quote are showroom-confirmed.
          </p>
        </div>

        <div className="heritage-overall-progress" aria-hidden="true"><span /></div>
      </div>
    </section>
  );
}
