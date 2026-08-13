import { describe, expect, it } from 'vitest';
import { getShowroomDirectionsUrl, getShowroomRegion, showroomRegions } from './SiteComponents';

describe('Sunaar showroom finder', () => {
  it.each([
    ['chandigarh', 'chandigarh'],
    ['manimajra', 'chandigarh'],
    ['lajpat', 'delhi'],
    ['rajouri', 'delhi'],
    ['pitampura', 'delhi'],
    ['jaipur', 'jaipur']
  ] as const)('groups %s under the %s region', (showroomId, expectedRegion) => {
    expect(getShowroomRegion(showroomId)).toBe(expectedRegion);
  });

  it('keeps the complete region filter order stable', () => {
    expect(showroomRegions.map((region) => region.id)).toEqual(['all', 'chandigarh', 'delhi', 'jaipur']);
  });

  it('builds a Google Maps search URL from verified showroom fields', () => {
    const url = getShowroomDirectionsUrl({
      name: 'Jaipur C Scheme showroom',
      address: 'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
      city: 'Jaipur'
    });

    expect(url).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(decodeURIComponent(url)).toContain('Jaipur C Scheme showroom');
    expect(decodeURIComponent(url)).toContain('Jaipuria Mansion');
  });
});
