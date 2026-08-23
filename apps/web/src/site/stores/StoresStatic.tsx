import { Navigation, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { storeRouteForId } from '../seoContent';
import { CinematicStore, getStoreDirectionsUrl, STORE_VIDEO_POSTER } from './stores.config';

export function StoresStatic({ stores }: { stores: CinematicStore[] }) {
  return (
    <section className="stores-static" aria-labelledby="stores-static-title">
      <div className="stores-static-hero">
        <img src={STORE_VIDEO_POSTER} width="1280" height="720" alt="A gold-lit view of India from space" />
        <div>
          <p>Our stores</p>
          <h1 id="stores-static-title">Seven showrooms. One standard.</h1>
        </div>
      </div>
      <ol className="stores-static-list">
        {stores.map((store) => (
          <li key={store.id} data-reveal>
            <span className="stores-static-diamond" aria-hidden="true" />
            <article>
              <p>{store.city}</p>
              <h2>{store.name}</h2>
              <address>{store.address}</address>
              <span>{store.hours}</span>
              <div>
                <a href={`tel:${store.phone.replace(/[^\d+]/g, '')}`}>
                  <Phone aria-hidden="true" />
                  {store.phone}
                </a>
                <a href={getStoreDirectionsUrl(store)} target="_blank" rel="noreferrer">
                  <Navigation aria-hidden="true" />
                  Directions
                </a>
                <Link to={storeRouteForId(store.id)}>Showroom page</Link>
              </div>
            </article>
          </li>
        ))}
      </ol>
      <footer className="stores-static-closing">
        <p>Sunaar The Jeweller</p>
        <h2>Wherever you find us, you find the same promise.</h2>
        <span>Chandigarh / Manimajra / Delhi NCR / Noida / Jaipur</span>
      </footer>
    </section>
  );
}
