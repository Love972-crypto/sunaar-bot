import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { StoreCard } from './StoreCard';
import type { CinematicStore, StoreBeatId } from './stores.config';

const DELHI_CARD_ORDER: CinematicStore['id'][] = [
  'pitampura',
  'rajouri-garden',
  'lajpat-nagar',
  'noida'
];

type PhoneStoreCardsProps = {
  stores: CinematicStore[];
  visibleBeat: StoreBeatId | null;
};

type ConnectorPath = {
  id: CinematicStore['id'];
  d: string;
};

const PHONE_LAYOUT_QUERY = '(max-width: 767px)';

function rounded(value: number) {
  return Math.round(value * 10) / 10;
}

export function PhoneStoreCards({ stores, visibleBeat }: PhoneStoreCardsProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef(new Map<CinematicStore['id'], HTMLDivElement>());
  const [connectorPaths, setConnectorPaths] = useState<ConnectorPath[]>([]);

  const delhiStores = useMemo(() => {
    const storesById = new Map(stores.map((store) => [store.id, store]));
    return DELHI_CARD_ORDER.flatMap((id) => {
      const store = storesById.get(id);
      return store ? [store] : [];
    });
  }, [stores]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const mediaQuery = window.matchMedia?.(PHONE_LAYOUT_QUERY);
    if (!layer || visibleBeat !== 'delhi' || !mediaQuery) {
      setConnectorPaths([]);
      return;
    }

    let frameId = 0;
    const measure = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        if (!mediaQuery.matches) {
          setConnectorPaths([]);
          return;
        }

        const layerRect = layer.getBoundingClientRect();
        if (!layerRect.width || !layerRect.height) return;

        const nextPaths = delhiStores.flatMap<ConnectorPath>((store, index) => {
          const slot = slotRefs.current.get(store.id);
          const pin = layer.parentElement?.querySelector<HTMLElement>(
            `.cinematic-store-pin[data-store="${store.id}"]`
          );
          const pinLayer = pin?.parentElement;
          if (!slot || !pin || !pinLayer) return [];

          const pinLayerRect = pinLayer.getBoundingClientRect();
          const pinX = pinLayerRect.left - layerRect.left + pin.offsetLeft;
          const pinY = pinLayerRect.top - layerRect.top + pin.offsetTop;
          const cardLeft = slot.offsetLeft;
          const cardRight = cardLeft + slot.offsetWidth;
          const anchorX = Math.max(cardLeft + 16, Math.min(cardRight - 16, pinX));
          const topRow = index < 2;
          const anchorY = topRow ? slot.offsetTop + slot.offsetHeight : slot.offsetTop;
          const elbowY = anchorY + (pinY - anchorY) * 0.52;

          return [
            {
              id: store.id,
              d: `M ${rounded(anchorX)} ${rounded(anchorY)} V ${rounded(elbowY)} H ${rounded(
                pinX
              )} V ${rounded(pinY)}`
            }
          ];
        });

        setConnectorPaths(nextPaths);
      });
    };

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resizeObserver?.observe(layer);
    if (layer.parentElement) resizeObserver?.observe(layer.parentElement);
    slotRefs.current.forEach((slot) => resizeObserver?.observe(slot));

    mediaQuery.addEventListener?.('change', measure);
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    measure();
    const settleTimer = window.setTimeout(measure, 420);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(settleTimer);
      resizeObserver?.disconnect();
      mediaQuery.removeEventListener?.('change', measure);
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [delhiStores, visibleBeat]);

  if (visibleBeat !== 'delhi') return null;

  return (
    <div
      ref={layerRef}
      className="cinematic-phone-store-card-layer"
      aria-label="Delhi NCR showroom details"
    >
      <svg
        className="cinematic-phone-store-connectors"
        width="100%"
        height="100%"
        aria-hidden="true"
        focusable="false"
      >
        {connectorPaths.map((connector, index) => (
          <path
            key={connector.id}
            data-store={connector.id}
            d={connector.d}
            pathLength={1}
            style={{ '--phone-connector-index': index } as CSSProperties}
          />
        ))}
      </svg>
      {delhiStores.map((store, index) => (
        <div
          key={store.id}
          ref={(node) => {
            if (node) slotRefs.current.set(store.id, node);
            else slotRefs.current.delete(store.id);
          }}
          className="cinematic-phone-store-card-slot"
          data-store={store.id}
          style={{ '--phone-card-index': index } as CSSProperties}
        >
          <StoreCard store={store} />
        </div>
      ))}
    </div>
  );
}
