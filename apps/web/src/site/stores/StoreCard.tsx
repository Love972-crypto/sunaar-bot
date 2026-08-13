import { Navigation, Phone } from 'lucide-react';
import { CinematicStore, getStoreDirectionsUrl } from './stores.config';

type StoreCardProps = {
  store: CinematicStore;
};

export function StoreCard({ store }: StoreCardProps) {
  const phoneHref = `tel:${store.phone.replace(/[^\d+]/g, '')}`;
  return (
    <article className="cinematic-store-card">
      <p className="cinematic-store-city">{store.city}</p>
      <h3>{store.name}</h3>
      <p className="cinematic-store-address">{store.address}</p>
      <p className="cinematic-store-hours">{store.hours}</p>
      <div className="cinematic-store-actions">
        <a href={phoneHref}>
          <Phone aria-hidden="true" />
          {store.phone}
        </a>
        <a href={getStoreDirectionsUrl(store)} target="_blank" rel="noreferrer">
          <Navigation aria-hidden="true" />
          Directions
        </a>
      </div>
    </article>
  );
}
