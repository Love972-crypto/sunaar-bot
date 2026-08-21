import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteSeo } from './SiteSeo';

vi.mock('./SiteContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./SiteContext')>();
  return {
    ...actual,
    usePublishedCollections: <T,>(fallback: T) => fallback,
    useSiteContext: () => ({ data: null, content: null })
  };
});

afterEach(() => {
  cleanup();
  document.head.querySelector('#sunaar-structured-data')?.remove();
});

describe('Sunaar Bandhan structured data', () => {
  it('publishes a complete FAQPage graph on the gold-scheme route', () => {
    render(
      <MemoryRouter initialEntries={['/gold-scheme']}>
        <SiteSeo />
      </MemoryRouter>
    );

    const script = document.head.querySelector<HTMLScriptElement>('#sunaar-structured-data');
    const structuredData = JSON.parse(script?.textContent ?? '{}') as {
      '@graph': Array<{ '@type': string; mainEntity?: unknown[] }>;
    };
    const faqPage = structuredData['@graph'].find((entry) => entry['@type'] === 'FAQPage');
    expect(faqPage?.mainEntity).toHaveLength(9);
  });
});
