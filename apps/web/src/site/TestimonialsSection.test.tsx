import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { publicReviewHighlights, TestimonialsSection } from './TestimonialsSection';

afterEach(cleanup);

describe('TestimonialsSection', () => {
  it('renders every sourced public review highlight', () => {
    render(<MemoryRouter><TestimonialsSection /></MemoryRouter>);

    expect(screen.getAllByRole('article')).toHaveLength(publicReviewHighlights.length);
    for (const review of publicReviewHighlights) {
      expect(screen.getByText(review.name)).toBeTruthy();
      expect(screen.getByRole('link', { name: new RegExp(review.name, 'i') }).getAttribute('href')).toBe(review.sourceUrl);
    }
  });

  it('discloses that review wording is paraphrased', () => {
    render(<MemoryRouter><TestimonialsSection /></MemoryRouter>);
    expect(screen.getByText(/paraphrased only for clarity/i)).toBeTruthy();
  });

  it('links written reviews to the dedicated video testimonial page', () => {
    render(<MemoryRouter><TestimonialsSection /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /watch video testimonials/i }).getAttribute('href')).toBe('/testimonials');
  });
});
