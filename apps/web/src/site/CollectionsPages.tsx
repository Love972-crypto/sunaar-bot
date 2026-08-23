import { ArrowRight, ArrowUpRight, ChevronRight, MessageCircle, Search, ShieldCheck, Store } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useChatDock } from './ChatDockContext';
import { DeferredImage } from './DeferredImage';
import { EnquiryForm, JewelleryGallery, PageHero, SectionHeading } from './SiteComponents';
import { ResponsiveSiteImage, resolveCollectionDeviceImage } from './ResponsiveSiteImage';
import { focalPointStyle, useManagedPageHero, usePublishedCollections, usePublishedPage } from './SiteContext';
import { collections, type Collection } from './siteData';

const collectionFilters = [
  { id: 'all', label: 'All' },
  { id: 'gold', label: 'Gold-led' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'bridal', label: 'Wedding' },
  { id: 'daily', label: 'Everyday' },
  { id: 'men', label: 'Men' }
] as const;

type CollectionFilter = (typeof collectionFilters)[number]['id'];

export const filterPatterns: Record<Exclude<CollectionFilter, 'all'>, RegExp> = {
  gold: /\bgold\b/i,
  diamond: /\bdiamond/i,
  bridal: /\b(bridal|wedding|kundan|mangalam)\b/i,
  daily: /\b(daily|everyday|light)\b/i,
  men: /\b(gents|men'?s?)\b/i
};

function collectionSearchText(collection: Collection) {
  return [
    collection.title,
    collection.eyebrow,
    collection.shortDescription,
    collection.story,
    ...collection.pieces.flatMap((piece) => [piece.name, piece.category])
  ]
    .join(' ')
    .toLocaleLowerCase('en-IN');
}

function CollectionsUnavailable() {
  return (
    <section className="not-found-page">
      <span>404</span>
      <h1>This collection page is not currently published.</h1>
      <Link to="/">Return home <ArrowRight size={16} /></Link>
    </section>
  );
}

export function CollectionsPage() {
  const activeCollections = usePublishedCollections(collections);
  const page = usePublishedPage('collections');
  const hero = useManagedPageHero('collections', {
    kicker: 'The collection house', title: 'Jewellery with eight distinct points of view.',
    body: 'Explore authentic Sunaar campaign and product imagery, then continue the conversation in a showroom for availability and a verified quote.',
    image: { src: '/site/images/diamond-editorial-official.webp', width: 1400, height: 1751, alt: 'Sunaar diamond jewellery editorial' },
    imagePosition: 'right top'
  });
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<CollectionFilter>('all');
  const visibleCollections = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('en-IN');
    return activeCollections.filter((collection) => {
      const searchable = collectionSearchText(collection);
      const matchesQuery = !normalizedQuery || searchable.includes(normalizedQuery);
      const matchesFilter = activeFilter === 'all' || filterPatterns[activeFilter].test(searchable);
      return matchesQuery && matchesFilter;
    });
  }, [activeCollections, activeFilter, query]);
  if (page?.isVisible === false) return <CollectionsUnavailable />;

  return (
    <>
      <PageHero
        kicker={hero.kicker}
        title={hero.title}
        body={hero.body}
        className="page-hero--portrait-right"
        image={hero.image}
        imagePosition={hero.imagePosition}
      />

      <section className="site-section collection-index">
        <SectionHeading
          kicker="All collections"
          title="Begin with a mood. Leave with clarity."
          body="Browse each collection story, then visit a showroom to confirm the exact design, fit and quote."
        />
        <div className="collection-discovery" data-reveal>
          <label className="collection-search">
            <span className="visually-hidden">Search Sunaar collections</span>
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search collections"
              autoComplete="off"
            />
          </label>
          <div className="collection-filter-control" role="group" aria-label="Filter collections">
            {collectionFilters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={activeFilter === filter.id ? 'is-active' : undefined}
                aria-pressed={activeFilter === filter.id}
                onClick={() => setActiveFilter(filter.id)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <p className="collection-result-count" aria-live="polite">
            {visibleCollections.length} {visibleCollections.length === 1 ? 'collection' : 'collections'}
          </p>
        </div>
        <div className="collection-index-grid">
          {visibleCollections.map((collection, index) => (
            <Link key={collection.slug} to={`/collections/${collection.slug}`} data-reveal>
              <div
                className={`collection-index-media collection-index-media--${collection.heroMode ?? 'wide'}`}
              >
                <ResponsiveSiteImage
                  desktop={collection.hero}
                  tablet={resolveCollectionDeviceImage(collection)}
                  mobile={resolveCollectionDeviceImage(collection)}
                  pictureClassName="collection-art-picture"
                  rootMargin="700px 0px"
                />
                <span>{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div>
                <p className="section-kicker">{collection.eyebrow}</p>
                <h2>{collection.title}</h2>
                <p>{collection.shortDescription}</p>
                <p className="collection-image-count">{collection.pieces.length} selected photographs</p>
                <span className="text-link">
                  Enter collection <ArrowUpRight size={15} />
                </span>
              </div>
            </Link>
          ))}
        </div>
        {!visibleCollections.length ? (
          <div className="collection-empty-state" role="status">
            <h2>No collection matches yet.</h2>
            <p>Try a broader collection name, material or occasion.</p>
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                setQuery('');
                setActiveFilter('all');
              }}
            >
              Reset collection finder
            </button>
          </div>
        ) : null}
      </section>

      <section className="collection-assurance-band">
        <article data-reveal>
          <ShieldCheck />
          <h2>Verified details</h2>
          <p>Weight, purity, certification, offers and final pricing are confirmed through the showroom.</p>
        </article>
        <article data-reveal>
          <Store />
          <h2>Showroom-first</h2>
          <p>See the scale, finish and fit in person across Sunaar’s seven verified showrooms.</p>
        </article>
        <article data-reveal>
          <MessageCircle />
          <h2>Ask in your language</h2>
          <p>Sunaar can guide you in your preferred language and help plan the right showroom visit.</p>
        </article>
      </section>
    </>
  );
}

export function CollectionDetailPage() {
  const { slug } = useParams();
  const { openChat } = useChatDock();
  const page = usePublishedPage('collections');
  const activeCollections = usePublishedCollections(collections);
  const collection = activeCollections.find((item) => item.slug === slug);

  if (page?.isVisible === false || !collection) {
    return (
      <section className="not-found-page">
        <span>404</span>
        <h1>This collection is not in the Sunaar house.</h1>
        <Link to="/collections">
          View all collections <ArrowRight size={16} />
        </Link>
      </section>
    );
  }

  const index = activeCollections.findIndex((item) => item.slug === collection.slug);
  const next = activeCollections[(index + 1) % activeCollections.length] ?? collection;
  const enquiryImage = collection.pieces[0] ?? collection.hero;

  return (
    <>
      <section
        className={[
          'collection-detail-hero',
          `collection-detail-hero--${collection.heroMode ?? 'wide'}`,
          `collection-detail-hero--${collection.slug}`
        ].join(' ')}
      >
        <ResponsiveSiteImage
          desktop={collection.hero}
          tablet={resolveCollectionDeviceImage(collection)}
          mobile={resolveCollectionDeviceImage(collection)}
          pictureClassName="collection-detail-art"
          loading="eager"
          fetchPriority="high"
        />
        <div className="collection-detail-shade" aria-hidden="true" />
        <div className="collection-breadcrumb">
          <Link to="/collections">Collections</Link>
          <ChevronRight size={14} />
          <span>{collection.title}</span>
        </div>
        <div className="collection-detail-copy">
          <p className="section-kicker">{collection.eyebrow}</p>
          <h1>{collection.title}</h1>
          <p>{collection.shortDescription}</p>
          <button
            type="button"
            className="button-light"
            onClick={() => openChat(`${collection.title} collection ke current designs dekhne hain`)}
          >
            <MessageCircle size={17} /> Ask about this collection
          </button>
        </div>
      </section>

      <section className="collection-story site-section">
        <div data-reveal>
          <p className="section-kicker">The collection story</p>
          <h2>Designed to be experienced, not scrolled past.</h2>
        </div>
        <p data-reveal>{collection.story}</p>
      </section>

      <section className="site-section collection-pieces">
        <SectionHeading
          kicker="Collection selection"
          title={`Inside ${collection.title}`}
          body="These are authentic Sunaar images. Current stock, dimensions, weight and price are confirmed by the showroom team."
        />
        <div className="collection-archive-line" data-reveal>
          <span>{String(collection.pieces.length).padStart(2, '0')} curated views</span>
          <span>Official Sunaar photography</span>
          <span>Price on request</span>
        </div>
        <JewelleryGallery pieces={collection.pieces} heading={`${collection.title} jewellery`} />
      </section>

      <section className="collection-visit-band">
        <div data-reveal>
          <p className="section-kicker">Price on request</p>
          <h2>The final quote belongs to the exact piece.</h2>
          <p>
            Gold rate, weight, purity, making, gemstones, certification and current showroom terms all shape the final
            bill.
          </p>
        </div>
        <div data-reveal>
          <Link className="button-light" to="/stores">
            Find a showroom <ArrowRight size={16} />
          </Link>
          <button
            className="button-outline-light"
            type="button"
            onClick={() => openChat(`${collection.title} ke liye showroom visit plan karni hai`)}
          >
            Plan with the bot
          </button>
        </div>
      </section>

      <section className="collection-enquiry">
        <div className="collection-enquiry-image" data-reveal>
          <DeferredImage
            src={enquiryImage.src}
            width={enquiryImage.width}
            height={enquiryImage.height}
            alt={enquiryImage.alt}
            style={focalPointStyle(enquiryImage)}
            rootMargin="700px 0px"
          />
        </div>
        <EnquiryForm
          defaultInterest={collection.title}
          title={`Plan a ${collection.title} viewing`}
          intro="Tell us your city and the kind of piece you want to explore."
        />
      </section>

      <Link className="next-collection" to={`/collections/${next.slug}`}>
        <span>
          <small>Next collection</small>
          <strong>{next.title}</strong>
        </span>
        <ArrowUpRight size={24} />
      </Link>
    </>
  );
}
