import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ResponsiveSiteImage } from './ResponsiveSiteImage';
import type { SiteImage } from './siteData';
import './BridalEditorialStory.css';

type EditorialPortrait = {
  id: string;
  desktop: SiteImage;
  mobile: SiteImage;
  revealSide: 'left' | 'right';
};

type EditorialLook = {
  id: string;
  eyebrow: string;
  heading: string;
  description: string;
  portraits: EditorialPortrait[];
};

function portrait(
  id: string,
  alt: string,
  revealSide: EditorialPortrait['revealSide'],
  height = 1800,
  mobileHeight = 1080
): EditorialPortrait {
  return {
    id,
    revealSide,
    desktop: {
      src: `/site/images/photoshoot-20260824/${id}-desktop.webp`,
      width: 1200,
      height,
      alt,
      focalX: 0.5,
      focalY: 0.5
    },
    mobile: {
      src: `/site/images/photoshoot-20260824/${id}-mobile.webp`,
      width: 720,
      height: mobileHeight,
      alt,
      focalX: 0.5,
      focalY: 0.5
    }
  };
}

export const BRIDAL_EDITORIAL_LOOKS: EditorialLook[] = [
  {
    id: 'mauve-poise',
    eyebrow: '01 / Mauve poise',
    heading: 'Jewellery changes the posture of a moment.',
    description: 'A soft palette lets every gold contour, stone and handcrafted detail hold its own.',
    portraits: [
      portrait('dsc03523', 'Sunaar model in a mauve ensemble wearing a gold choker, pendant and bangles', 'left'),
      portrait('dsc03652', 'Sunaar model presenting layered gold necklaces and bangles with a mauve ensemble', 'right')
    ]
  },
  {
    id: 'coral-glow',
    eyebrow: '02 / Coral glow',
    heading: 'Light finds a different detail every time.',
    description: 'Layered necklaces, rings and bangles come together without losing the character of each piece.',
    portraits: [
      portrait('dsc03936', 'Sunaar model in a coral bridal ensemble wearing layered gold jewellery', 'left'),
      portrait('dsc03984', 'Sunaar model wearing a statement gold necklace, earrings, rings and bangles', 'right'),
      portrait('dsc04227', 'Close editorial portrait of a Sunaar model highlighting a gold choker and bangles', 'left')
    ]
  },
  {
    id: 'bridal-regalia',
    eyebrow: '03 / Bridal regalia',
    heading: 'Craft carries the look before the room sees it.',
    description: 'Traditional silhouettes feel considered when proportion, colour and ornament move as one.',
    portraits: [
      portrait('dsc04557', 'Full-length Sunaar bridal portrait with traditional gold necklaces and bangles', 'left'),
      portrait('dsc04564', 'Sunaar bridal portrait highlighting a broad gold necklace and coordinated bangles', 'right'),
      portrait('dsc04784', 'Seated Sunaar bridal portrait with layered gold jewellery and an ornate red ensemble', 'left')
    ]
  },
  {
    id: 'scarlet-ceremony',
    eyebrow: '04 / Scarlet ceremony',
    heading: 'The final expression is always personal.',
    description: 'Three distinct ways to wear tradition, photographed as complete looks rather than isolated details.',
    portraits: [
      portrait('dsc05027', 'Sunaar model in a vivid scarlet ensemble wearing a gold choker and pendant', 'right', 1910, 1146),
      portrait('dsc05335', 'Sunaar model in a red sari wearing coordinated gold necklaces and bangles', 'left'),
      portrait('dsc05366', 'Sunaar model presenting rings and bangles with a traditional red sari', 'right')
    ]
  }
];

export function BridalEditorialStory() {
  return (
    <section className="bridal-editorial-story" aria-labelledby="bridal-editorial-heading">
      <header className="bridal-editorial-intro" data-reveal>
        <div>
          <p className="section-kicker">The Sunaar portrait study</p>
          <h2 id="bridal-editorial-heading">Eleven portraits. Four moods. One house.</h2>
        </div>
        <div className="bridal-editorial-intro-copy">
          <p>
            A new editorial series shaped around the jewellery itself: its scale, movement, colour and the way it
            completes a presence.
          </p>
          <Link to="/collections/bridal-edit">
            Explore the Bridal Edit <ArrowRight size={17} />
          </Link>
        </div>
      </header>

      <div className="bridal-editorial-looks">
        {BRIDAL_EDITORIAL_LOOKS.map((look, lookIndex) => (
          <article
            key={look.id}
            className="bridal-editorial-look"
            data-editorial-look={look.id}
            data-editorial-order={lookIndex + 1}
          >
            <div className="bridal-editorial-look-copy" data-reveal>
              <p className="section-kicker">{look.eyebrow}</p>
              <h3>{look.heading}</h3>
              <p>{look.description}</p>
            </div>

            <div className="bridal-editorial-grid">
              {look.portraits.map((image, imageIndex) => (
                <figure
                  key={image.id}
                  className="bridal-editorial-frame"
                  data-reveal
                  data-editorial-side={image.revealSide}
                  data-editorial-frame={imageIndex + 1}
                  data-media-id={image.id}
                >
                  <ResponsiveSiteImage
                    desktop={image.desktop}
                    tablet={image.desktop}
                    mobile={image.mobile}
                    pictureClassName="bridal-editorial-picture"
                    rootMargin={imageIndex === 0 ? '1000px 0px' : '700px 0px'}
                  />
                  <figcaption aria-hidden="true">
                    <span>{String(lookIndex + 1).padStart(2, '0')}</span>
                    <i>{String(imageIndex + 1).padStart(2, '0')}</i>
                  </figcaption>
                </figure>
              ))}
            </div>
          </article>
        ))}
      </div>

      <footer className="bridal-editorial-finale" data-reveal>
        <p>Made to be seen in detail. Chosen to feel entirely your own.</p>
        <Link to="/stores">
          Experience the collection in a showroom <ArrowRight size={17} />
        </Link>
      </footer>
    </section>
  );
}
