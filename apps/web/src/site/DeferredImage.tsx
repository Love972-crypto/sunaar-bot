import { ImgHTMLAttributes, useEffect, useRef, useState } from 'react';

const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';

type DeferredImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string;
  rootMargin?: string;
};

export function DeferredImage({ src, rootMargin = '700px 0px', ...props }: DeferredImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    const image = imageRef.current;
    if (!image || requested) return;

    const requestImage = () => setRequested(true);
    const bounds = image.getBoundingClientRect();
    const margin = Number.parseFloat(rootMargin) || 0;
    if (
      !(bounds.width === 0 && bounds.height === 0) &&
      bounds.top < window.innerHeight + margin &&
      bounds.bottom > -margin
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

  return (
    <img
      {...props}
      ref={imageRef}
      src={requested ? src : TRANSPARENT_PIXEL}
      data-deferred-src={src}
      data-deferred-state={requested ? 'requested' : 'waiting'}
      loading="lazy"
      decoding={props.decoding ?? 'async'}
      {...{ fetchpriority: requested ? 'low' : 'auto' }}
    />
  );
}
