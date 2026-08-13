import { CSSProperties, PointerEvent } from 'react';
import { StoreCard } from './StoreCard';
import type { CinematicStore, StorePosition } from './stores.config';

type StorePinProps = {
  store: CinematicStore;
  position: StorePosition;
  active: boolean;
  index: number;
  calibrating: boolean;
  onPositionChange: (id: CinematicStore['id'], position: StorePosition, finished: boolean) => void;
};

type PinStyle = CSSProperties & {
  '--pin-x': string;
  '--pin-y': string;
  '--pin-delay': string;
  '--card-offset-y': string;
  '--mobile-card-offset-y': string;
  '--mobile-leader-height': string;
};

export function StorePin({ store, position, active, index, calibrating, onPositionChange }: StorePinProps) {
  const style: PinStyle = {
    '--pin-x': `${position.x}%`,
    '--pin-y': `${position.y}%`,
    '--pin-delay': `${index * 60}ms`,
    '--card-offset-y': `${store.card.offsetY}px`,
    '--mobile-card-offset-y': `${store.mobileCard.offsetY}px`,
    '--mobile-leader-height': `${store.mobileCard.leaderLength}px`
  };

  const updateCalibrationPosition = (event: PointerEvent<HTMLLIElement>, finished: boolean) => {
    if (!calibrating || (!finished && !event.currentTarget.hasPointerCapture(event.pointerId))) return;
    const frame = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!frame) return;
    const next = {
      x: Math.max(0, Math.min(100, ((event.clientX - frame.left) / frame.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - frame.top) / frame.height) * 100))
    };
    onPositionChange(store.id, next, finished);
  };

  return (
    <li
      className={`cinematic-store-pin cinematic-store-pin--${store.card.side} cinematic-store-pin--card-${
        store.mobileCard.direction
      }${active ? ' is-active' : ''}${calibrating ? ' is-calibrating' : ''}`}
      data-store={store.id}
      style={style}
      onPointerDown={(event) => {
        if (!calibrating) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateCalibrationPosition(event, false);
      }}
      onPointerMove={(event) => updateCalibrationPosition(event, false)}
      onPointerUp={(event) => {
        updateCalibrationPosition(event, true);
        event.currentTarget.releasePointerCapture(event.pointerId);
      }}
    >
      <span className="cinematic-pin-stem" aria-hidden="true" />
      <span className="cinematic-pin-ripple cinematic-pin-ripple--one" aria-hidden="true" />
      <span className="cinematic-pin-ripple cinematic-pin-ripple--two" aria-hidden="true" />
      <span className="cinematic-pin-diamond" aria-hidden="true" />
      <span className="cinematic-pin-leader" aria-hidden="true" />
      <StoreCard store={store} />
    </li>
  );
}
