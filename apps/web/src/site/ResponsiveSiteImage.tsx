import { CSSProperties, ImgHTMLAttributes, useEffect, useRef, useState } from 'react';
import { focalPointStyle } from './SiteContext';
import type { Collection, SiteImage } from './siteData';

const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

// Curated narrow-canvas overview frames; desktop campaign artwork stays unchanged.
const COLLECTION_DEVICE_IMAGE_BY_SLUG: Record<string, string> = {
  'turkish-treasure': '/site/images/collections/turkish-treasure/03.webp',
  'swarna-mohini': '/site/images/collections/swarna-mohini/02.webp',
  'luxe-gents': '/site/images/collections/luxe-gents/03.webp',
  mangalam: '/site/images/collections/mangalam/06.webp',
  'bridal-edit': '/site/images/collections/bridal-edit/01.webp',
  'diamond-love': '/site/images/collections/diamond-love/05.webp',
  'kundan-glory': '/site/images/collections/kundan-glory/01.webp',
  'daily-bling': '/site/images/collections/daily-bling/04.webp'
};

type ResponsiveSiteImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  'alt' | 'height' | 'loading' | 'src' | 'srcSet' | 'width'
> & {
  desktop: SiteImage;
  mobile?: SiteImage;
  tablet?: SiteImage;
  tabletLandscape?: SiteImage;
  tabletPortrait?: SiteImage;
  pictureClassName?: string;
  loading?: 'eager' | 'lazy';
  rootMargin?: string;
  fetchPriority?: 'auto' | 'high' | 'low';
};

function imageScore(image: SiteImage) {
  const ratio = image.width / Math.max(1, image.height);
  const mobileFriendly = ratio >= 0.55 && ratio <= 1.2;
  const label = `${'name' in image && typeof image.name === 'string' ? image.name : ''} ${image.alt}`;
  const collectionOverview = /\b(necklace|set|selection|portrait|chain)\b/i.test(label);
  const detailOnly = /\b(rings?|earrings?|jhumkas?|bangles?|bracelets?|kadas?)\b/i.test(label)
    && !collectionOverview;
  return image.width * image.height
    * (mobileFriendly ? 1 : 0.42)
    * (collectionOverview ? 1.35 : detailOnly ? 0.74 : 1);
}

export function resolveCollectionDeviceImage(collection: Collection): SiteImage {
  if (collection.hero.mobile?.src) return collection.hero.mobile;

  const preferredSource = COLLECTION_DEVICE_IMAGE_BY_SLUG[collection.slug];
  const preferredImage = collection.pieces.find((image) => image.src === preferredSource);
  if (preferredImage) return preferredImage;

  return [...collection.pieces]
    .filter((image) => Boolean(image.src))
    .sort((left, right) => imageScore(right) - imageScore(left))[0] ?? collection.hero;
}

export function ResponsiveSiteImage({
  desktop,
  mobile,
  tablet,
  tabletLandscape,
  tabletPortrait,
  pictureClassName = '',
  loading = 'lazy',
  rootMargin = '800px 0px',
  fetchPriority = loading === 'eager' ? 'high' : 'low',
  className,
  style,
  ...props
}: ResponsiveSiteImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [requested, setRequested] = useState(loading === 'eager');
  const phoneImage = mobile ?? desktop.mobile ?? tablet?.mobile ?? tablet;
  const tabletImage = tablet ?? desktop.mobile ?? mobile;
  const portraitTabletImage = tabletPortrait ?? tabletImage;
  const landscapeTabletImage = tabletLandscape ?? tabletImage;

  useEffect(() => {
    const image = imageRef.current;
    if (!image || requested) return;

    const requestImage = () => setRequested(true);
    const bounds = image.getBoundingClientRect();
    const margin = Number.parseFloat(rootMargin) || 0;
    if (
      !(bounds.width === 0 && bounds.height === 0)
      && bounds.top < window.innerHeight + margin
      && bounds.bottom > -margin
    ) {
      requestImage();
      return;
    }

    if (!('IntersectionObserver' in window)) {
      requestImage();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        requestImage();
        observer.disconnect();
      },
      { rootMargin, threshold: 0 }
    );
    observer.observe(image);
    return () => observer.disconnect();
  }, [requested, rootMargin]);

  const resolvedStyle: CSSProperties = {
    ...focalPointStyle(desktop),
    ...(phoneImage ? {
      '--sunaar-mobile-focal': `${(phoneImage.focalMobileX ?? phoneImage.focalX ?? 0.5) * 100}% ${(phoneImage.focalMobileY ?? phoneImage.focalY ?? 0.5) * 100}%`
    } : {}),
    ...style
  };

  return (
    <picture
      className={['responsive-site-picture', pictureClassName].filter(Boolean).join(' ')}
      data-desktop-src={desktop.src}
      data-tablet-src={tabletImage?.src}
      data-tablet-landscape-src={landscapeTabletImage?.src}
      data-tablet-portrait-src={portraitTabletImage?.src}
      data-mobile-src={phoneImage?.src}
      data-image-state={requested ? 'requested' : 'waiting'}
    >
      {phoneImage ? (
        <source
          media="(max-width: 620px)"
          srcSet={requested ? phoneImage.src : TRANSPARENT_PIXEL}
        />
      ) : null}
      {portraitTabletImage ? (
        <source
          media="(min-width: 621px) and (max-width: 1024px) and (orientation: portrait)"
          srcSet={requested ? portraitTabletImage.src : TRANSPARENT_PIXEL}
        />
      ) : null}
      {landscapeTabletImage ? (
        <source
          media="(min-width: 621px) and (max-width: 1024px) and (orientation: landscape)"
          srcSet={requested ? landscapeTabletImage.src : TRANSPARENT_PIXEL}
        />
      ) : null}
      {tabletImage && !tabletPortrait && !tabletLandscape ? (
        <source
          media="(max-width: 1024px)"
          srcSet={requested ? tabletImage.src : TRANSPARENT_PIXEL}
        />
      ) : null}
      <img
        {...props}
        ref={imageRef}
        className={className}
        src={requested ? desktop.src : TRANSPARENT_PIXEL}
        width={desktop.width}
        height={desktop.height}
        alt={desktop.alt}
        loading={loading}
        decoding={props.decoding ?? 'async'}
        style={resolvedStyle}
        {...{ fetchpriority: requested ? fetchPriority : 'auto' }}
      />
    </picture>
  );
}
