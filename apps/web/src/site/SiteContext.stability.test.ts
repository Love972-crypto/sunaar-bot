import { describe, expect, it } from 'vitest';
import {
  samePublicSiteContext,
  samePublishedSiteSnapshot,
  type PublicSiteContext,
  type PublishedSiteSnapshot
} from './SiteContext';

const publicContext: PublicSiteContext = {
  brandName: 'Sunaar The Jeweller',
  whatsappUrl: 'https://wa.me/917028970289',
  goldRate: null,
  showrooms: [{
    id: 'chandigarh',
    name: 'Jewellery Market',
    city: 'Chandigarh',
    address: 'Sector 22D',
    phone: '+91 86997 77022',
    timing: '10:45 AM to 8:15 PM'
  }]
};

const publishedSnapshot: PublishedSiteSnapshot = {
  schemaVersion: 1,
  version: 7,
  publishedAt: '2026-08-26T10:00:00.000Z',
  pages: {},
  collections: [],
  businessFacts: {},
  stores: [],
  media: {}
};

describe('site context stability', () => {
  it('retains public context identity only when the refreshed facts are unchanged', () => {
    expect(samePublicSiteContext(publicContext, structuredClone(publicContext))).toBe(true);
    expect(samePublicSiteContext(publicContext, {
      ...structuredClone(publicContext),
      whatsappUrl: 'https://wa.me/910000000000'
    })).toBe(false);
  });

  it('retains a published snapshot only when both metadata and content match', () => {
    expect(samePublishedSiteSnapshot(publishedSnapshot, structuredClone(publishedSnapshot))).toBe(true);
    expect(samePublishedSiteSnapshot(publishedSnapshot, {
      ...structuredClone(publishedSnapshot),
      businessFacts: { 'offer.making': { text: '0% making' } }
    })).toBe(false);
    expect(samePublishedSiteSnapshot(publishedSnapshot, {
      ...structuredClone(publishedSnapshot),
      version: 8
    })).toBe(false);
  });
});
