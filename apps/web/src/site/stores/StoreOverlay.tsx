import { useMemo, useState } from 'react';
import { StorePin } from './StorePin';
import {
  BEATS,
  PIN_POSITIONS,
  PIN_POSITIONS_MOBILE,
  STORE_OVERLAY_BEATS,
  type CinematicStore,
  type StoreBeatId,
  type StorePosition
} from './stores.config';

type StoreOverlayProps = {
  stores: CinematicStore[];
  activeBeat: StoreBeatId | null;
  calibrationBeat: StoreBeatId | null;
  mobileMode: boolean;
};

export function StoreOverlay({ stores, activeBeat, calibrationBeat, mobileMode }: StoreOverlayProps) {
  const [positionOverrides, setPositionOverrides] = useState<Partial<Record<CinematicStore['id'], StorePosition>>>({});
  const basePositions = mobileMode ? PIN_POSITIONS_MOBILE : PIN_POSITIONS;
  const visibleBeat = calibrationBeat ?? activeBeat;
  const beatSource = calibrationBeat ? BEATS : STORE_OVERLAY_BEATS;
  const beat = beatSource.find((item) => item.id === visibleBeat);
  const activeStores = useMemo(() => new Set(beat?.stores ?? []), [beat]);

  const updatePosition = (id: CinematicStore['id'], position: StorePosition, finished: boolean) => {
    setPositionOverrides((current) => ({ ...current, [id]: position }));
    if (finished) {
      console.info(`[stores calibration] ${id}: { x: ${position.x.toFixed(2)}, y: ${position.y.toFixed(2)} }`);
    }
  };

  return (
    <div className="cinematic-store-overlay" data-beat={visibleBeat ?? 'travel'}>
      <div className={`cinematic-stores-intro${visibleBeat === 'intro' ? ' is-active' : ''}`}>
        <p>Our stores</p>
        <h1>Six showrooms. One standard.</h1>
        <span>Scroll to follow the journey</span>
      </div>

      <ol className="cinematic-store-pin-layer" aria-label="Sunaar showroom locations">
        {stores.map((store) => (
          <StorePin
            key={store.id}
            store={store}
            position={positionOverrides[store.id] ?? basePositions[store.id]}
            active={activeStores.has(store.id)}
            index={Math.max(0, beat?.stores.indexOf(store.id) ?? 0)}
            calibrating={Boolean(calibrationBeat && activeStores.has(store.id))}
            onPositionChange={updatePosition}
          />
        ))}
      </ol>

      <div className={`cinematic-stores-outro${visibleBeat === 'outro' ? ' is-active' : ''}`}>
        <p>Sunaar The Jeweller</p>
        <h2>Wherever you find us, you find the same promise.</h2>
        <span>Chandigarh / Manimajra / New Delhi / Jaipur</span>
      </div>

      {calibrationBeat ? (
        <div className="cinematic-calibration-note">Calibration: drag a diamond and read the console</div>
      ) : null}
    </div>
  );
}
