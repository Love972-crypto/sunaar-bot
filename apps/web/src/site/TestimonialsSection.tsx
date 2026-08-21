import { ArrowUpRight, CirclePlay, Quote } from 'lucide-react';
import { Link } from 'react-router-dom';

type TestimonialsSectionProps = {
  eyebrow?: string;
  heading?: string;
  description?: string;
};

export const publicReviewHighlights = [
  {
    name: 'Nisha',
    location: 'Sector 22, Chandigarh',
    highlight: 'Beautiful designs, genuine quality, the zero-making offer and thoughtful assistance made the visit feel easy and reassuring.',
    source: 'Justdial',
    sourceUrl: 'https://www.justdial.com/Chandigarh/Sunaar-The-Jeweller-Near-Bata-Chandigarh-Sector-22/0172PX172-X172-221122231819-L4X4_BZDET/reviews'
  },
  {
    name: 'Shivam',
    location: 'NAC Manimajra, Chandigarh',
    highlight: 'The diamond sets and gold bracelet collection stood out, along with Manisha\'s patient guidance throughout the selection.',
    source: 'Justdial',
    sourceUrl: 'https://www.justdial.com/Chandigarh/Sunaar-The-Jeweller-Nac-Market/0172PX172-X172-230907150046-B1R5_BZDET/reviews'
  },
  {
    name: 'Shivani',
    location: 'Sector 22, Chandigarh',
    highlight: 'The service felt personal and courteous, with special appreciation for Sunil\'s warm and respectful approach.',
    source: 'Justdial',
    sourceUrl: 'https://www.justdial.com/Chandigarh/Sunaar-The-Jeweller-Near-Bata-Chandigarh-Sector-22/0172PX172-X172-221122231819-L4X4_BZDET/reviews'
  },
  {
    name: 'Harjinder Singh',
    location: 'Sector 22, Chandigarh',
    highlight: 'A satisfying showroom experience from start to finish, with Namrata making the visit especially comfortable.',
    source: 'Justdial',
    sourceUrl: 'https://www.justdial.com/Chandigarh/Sunaar-The-Jeweller-Near-Bata-Chandigarh-Sector-22/0172PX172-X172-221122231819-L4X4_BZDET/reviews'
  },
  {
    name: 'Rukhsar Akhtar',
    location: 'Sunaar mobile app customer',
    highlight: 'The zero-making offer, cooperative team and Poornima\'s guidance on the savings scheme were the memorable details.',
    source: 'Google Play',
    sourceUrl: 'https://play.google.com/store/apps/details?hl=en_IN&id=com.sunaarandroid.app'
  }
] as const;

export function TestimonialsSection({
  eyebrow = 'Customer voices',
  heading = 'The details customers remember.',
  description = 'Public review highlights from Sunaar visits, paraphrased only for clarity. Follow each source to read the original review.'
}: TestimonialsSectionProps) {
  return (
    <section className="customer-voices-section" aria-labelledby="customer-voices-heading">
      <header className="customer-voices-header" data-reveal>
        <div>
          <p className="section-kicker">{eyebrow}</p>
          <h2 id="customer-voices-heading">{heading}</h2>
        </div>
        <div className="customer-voices-summary">
          <p>{description}</p>
          <Link to="/testimonials">
            <CirclePlay size={16} aria-hidden="true" /> Watch video testimonials
          </Link>
        </div>
      </header>

      <div className="customer-voices-grid">
        {publicReviewHighlights.map((review, index) => (
          <article className="customer-voice" key={`${review.name}-${review.source}`} data-reveal>
            <div className="customer-voice-mark" aria-hidden="true">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <Quote size={22} />
            </div>
            <p>{review.highlight}</p>
            <footer>
              <div>
                <strong>{review.name}</strong>
                <span>{review.location}</span>
              </div>
              <a href={review.sourceUrl} target="_blank" rel="noreferrer" aria-label={`Read ${review.name}'s original review on ${review.source}`}>
                {review.source} <ArrowUpRight size={14} />
              </a>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
}
