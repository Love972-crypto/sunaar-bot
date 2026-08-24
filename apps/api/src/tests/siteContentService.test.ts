import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';

const configMock = vi.hoisted(() => ({ DATABASE_PROVIDER: 'sqlite', SQLITE_DB_PATH: '' }));
vi.mock('../config.js', () => ({ config: configMock }));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;
let content: typeof import('../services/siteContentService.js') | null = null;

const owner: AuthUser = {
  id: 'site-owner-1',
  email: 'owner@example.com',
  fullName: 'Site Owner',
  role: 'owner',
  accessRank: 3
};

describe('website content draft and publication lifecycle', () => {
  beforeEach(async () => {
    vi.resetModules();
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-site-content-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'site-content.sqlite');
    db = await import('../db.js');
    const migrations = await import('../services/migrationService.js');
    await migrations.runMigrations();
    await db.query(
      `INSERT INTO users(id, email, password_hash, full_name, role_id)
       SELECT $1,$2,'test-hash',$3,id FROM roles WHERE name = 'owner'`,
      [owner.id, owner.email, owner.fullName]
    );
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();
  });

  afterEach(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    content = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('keeps drafts private until one atomic publication and can roll back to the first snapshot', async () => {
    const initial = await content!.getPublishedSiteSnapshot();
    expect(initial?.version).toBe(1);
    expect(initial?.schemaVersion).toBe(1);
    expect(initial?.stores).toHaveLength(7);
    expect(initial?.stores).toContainEqual(expect.objectContaining({
      key: 'noida',
      name: 'Wave One, Sector 18',
      city: 'Noida',
      pincode: '201301',
      email: 'n18.sunaar@thestjgroup.com',
      phone: '+91 7028970289'
    }));
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const firstPublicationId = bootstrap.publications.find((publication) => publication.version === 1)?.id;
    expect(firstPublicationId).toBeTruthy();

    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    await content!.updateSitePageDraft(
      'home',
      {
        ...home.draft!,
        title: 'Draft-only Sunaar homepage',
        seo: {
          ...home.draft!.seo,
          noIndex: true,
          author: 'Sunaar Editorial Team',
          reviewedAt: '2026-08-23'
        }
      },
      owner.id
    );

    expect((await content!.getPublishedSiteSnapshot())?.pages.home.title).toBe('Sunaar The Jeweller');
    expect((await content!.getDraftSitePreview()).snapshot.pages.home.title).toBe('Draft-only Sunaar homepage');
    expect((await content!.getDraftSitePreview()).snapshot.pages.home.seo).toMatchObject({
      noIndex: true,
      author: 'Sunaar Editorial Team',
      reviewedAt: '2026-08-23'
    });

    const publication = await content!.publishSiteDraft(owner);
    expect(publication.published).toBe(true);
    expect((await content!.getPublishedSiteSnapshot())?.pages.home.title).toBe('Draft-only Sunaar homepage');
    expect((await content!.getPublishedSiteSnapshot())?.pages.home.seo.noIndex).toBe(true);

    const rollback = await content!.rollbackSitePublication(firstPublicationId!, owner);
    expect(rollback.rolledBack).toBe(true);
    const rolledBackSnapshot = await content!.getPublishedSiteSnapshot();
    expect(rolledBackSnapshot?.pages.home.title).toBe('Sunaar The Jeweller');
    expect(rolledBackSnapshot?.stores).toContainEqual(expect.objectContaining({
      key: 'noida',
      email: 'n18.sunaar@thestjgroup.com'
    }));
  });

  it('publishes separate PC and phone collection imagery with one shared product description', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const collection = bootstrap.collections.find((item) => item.draft?.gallery.length) ?? bootstrap.collections[0]!;
    const original = collection.draft!;
    const firstPiece = original.gallery[0]!;
    const firstPublicationId = bootstrap.publications.find((publication) => publication.version === 1)?.id;
    expect(firstPiece).toBeTruthy();
    expect(firstPublicationId).toBeTruthy();

    const sharedDescription = 'Owner-approved antique gold design for showroom enquiry.';
    const nextContent = {
      ...original,
      heroMobile: {
        src: `/site/images/collections/${collection.slug}/phone-cover.webp`,
        alt: original.hero.alt,
        focalX: 0.42,
        focalY: 0.36
      },
      gallery: original.gallery.map((piece, index) => index === 0 ? {
        ...piece,
        description: sharedDescription,
        isVisible: true,
        mobileMedia: {
          src: `/site/images/collections/${collection.slug}/phone-product.webp`,
          alt: piece.media.alt,
          focalX: 0.48,
          focalY: 0.31
        }
      } : {
        ...piece,
        isVisible: false
      })
    };

    await content!.updateSiteCollectionDraft(
      collection.slug,
      {
        content: nextContent,
        displayOrder: collection.displayOrder,
        isVisible: true
      },
      owner.id
    );

    const publishedBefore = (await content!.getPublishedSiteSnapshot())!.collections.find((item) => item.slug === collection.slug)!;
    expect(publishedBefore.heroMobile).toBeUndefined();

    const previewCollection = (await content!.getDraftSitePreview()).snapshot.collections.find((item) => item.slug === collection.slug)!;
    expect(previewCollection.hero.src).toBe(original.hero.src);
    expect(previewCollection.heroMobile).toMatchObject({
      src: `/site/images/collections/${collection.slug}/phone-cover.webp`,
      alt: original.hero.alt
    });
    expect(previewCollection.gallery[0]).toMatchObject({
      description: sharedDescription,
      isVisible: true,
      mobileMedia: {
        src: `/site/images/collections/${collection.slug}/phone-product.webp`,
        alt: firstPiece.media.alt
      }
    });
    if (previewCollection.gallery[1]) expect(previewCollection.gallery[1].isVisible).toBe(false);

    const publication = await content!.publishSiteDraft(owner);
    expect(publication.published).toBe(true);
    const publishedCollection = (await content!.getPublishedSiteSnapshot())!.collections.find((item) => item.slug === collection.slug)!;
    expect(publishedCollection.heroMobile?.src).toBe(`/site/images/collections/${collection.slug}/phone-cover.webp`);
    expect(publishedCollection.gallery[0]?.description).toBe(sharedDescription);
    expect(publishedCollection.gallery[0]?.mobileMedia?.src).toBe(`/site/images/collections/${collection.slug}/phone-product.webp`);

    await content!.rollbackSitePublication(firstPublicationId!, owner);
    const rolledBackCollection = (await content!.getPublishedSiteSnapshot())!.collections.find((item) => item.slug === collection.slug)!;
    expect(rolledBackCollection.heroMobile).toBeUndefined();
    expect(rolledBackCollection.gallery[0]?.description).toBeUndefined();
  });

  it('validates the verified Noida email before a store draft can be saved', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const noida = bootstrap.stores.find((store) => store.key === 'noida')!;

    await expect(content!.updateSiteStoreDraft(
      noida.key,
      {
        content: { ...noida.draft!, email: 'not-an-email' },
        displayOrder: noida.displayOrder,
        isVisible: true
      },
      owner.id
    )).rejects.toBeTruthy();

    expect((await content!.getPublishedSiteSnapshot())?.stores).toContainEqual(expect.objectContaining({
      key: 'noida',
      email: 'n18.sunaar@thestjgroup.com'
    }));

    const chandigarh = bootstrap.stores.find((store) => store.key === 'chandigarh')!;
    await expect(content!.updateSiteStoreDraft(
      chandigarh.key,
      {
        content: { ...chandigarh.draft!, email: '' },
        displayOrder: chandigarh.displayOrder,
        isVisible: true
      },
      owner.id
    )).resolves.toBeTruthy();
    expect(
      (await content!.getWebsiteAdminBootstrap(owner)).stores.find((store) => store.key === 'chandigarh')?.draft?.email
    ).toBeNull();
  });

  it('upgrades a schema-7 store network with Noida in deterministic display order', async () => {
    await db!.query("DELETE FROM site_stores WHERE store_key = 'noida'");
    await db!.query("UPDATE site_stores SET display_order = 5 WHERE store_key = 'jaipur'");
    await db!.query('UPDATE site_content_schema_state SET schema_version = 7 WHERE singleton_id = 1');
    await db!.closeDb();

    vi.resetModules();
    db = await import('../db.js');
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();

    const bootstrap = await content.getWebsiteAdminBootstrap(owner);
    expect(bootstrap.stores.map((store) => store.key)).toEqual([
      'chandigarh',
      'manimajra',
      'lajpat',
      'rajouri',
      'pitampura',
      'noida',
      'jaipur'
    ]);
    expect(bootstrap.stores.map((store) => store.displayOrder)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect((await content.getPublishedSiteSnapshot())?.stores).toContainEqual(expect.objectContaining({
      key: 'noida',
      name: 'Wave One, Sector 18',
      email: 'n18.sunaar@thestjgroup.com'
    }));
  });

  it('upgrades default schema-8 SEO metadata without overwriting owner-authored fields', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    const collections = bootstrap.pages.find((page) => page.slug === 'collections')!;
    const ownerDescription = 'Owner-authored homepage description that must remain unchanged.';
    const legacyHome = {
      ...home.published!,
      seo: {
        ...home.published!.seo,
        title: 'Sunaar The Jeweller | Sunaar The Jeweller',
        description: ownerDescription
      }
    };
    const legacyCollections = {
      ...collections.published!,
      seo: {
        ...collections.published!.seo,
        title: 'Collections | Sunaar The Jeweller',
        description: 'Explore authentic Sunaar jewellery collections and request a showroom consultation.'
      }
    };

    await db!.query(
      'UPDATE site_pages SET draft_content = $2, published_content = $2 WHERE slug = $1',
      ['home', JSON.stringify(legacyHome)]
    );
    await db!.query(
      'UPDATE site_pages SET draft_content = $2, published_content = $2 WHERE slug = $1',
      ['collections', JSON.stringify(legacyCollections)]
    );
    await db!.query('UPDATE site_content_schema_state SET schema_version = 8 WHERE singleton_id = 1');
    await db!.closeDb();

    vi.resetModules();
    db = await import('../db.js');
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();

    const migrated = await content.getPublishedSiteSnapshot();
    expect(migrated?.pages.home.seo).toMatchObject({
      title: 'Sunaar The Jeweller | Gold, Diamond & Bridal Jewellery',
      description: ownerDescription
    });
    expect(migrated?.pages.collections.seo).toMatchObject({
      title: 'Jewellery Collections | Sunaar The Jeweller'
    });
    expect(migrated?.pages.collections.seo.description.length).toBeGreaterThanOrEqual(90);
  });

  it('upgrades the legacy schema-9 homepage hero to the responsive Sanshi media set', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    const legacyHome = {
      ...home.published!,
      sections: {
        ...home.published!.sections,
        hero: {
          ...(home.published!.sections.hero as Record<string, unknown>),
          media: {
            src: '/site/images/editorial-hero.webp',
            alt: 'Luxury Indian jewellery editorial created for the Sunaar website',
            width: 1672,
            height: 941,
            focalX: 0.68,
            focalY: 0.36
          }
        }
      }
    };

    await db!.query(
      'UPDATE site_pages SET draft_content = $2, published_content = $2 WHERE slug = $1',
      ['home', JSON.stringify(legacyHome)]
    );
    await db!.query('UPDATE site_content_schema_state SET schema_version = 9 WHERE singleton_id = 1');
    await db!.closeDb();

    vi.resetModules();
    db = await import('../db.js');
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();

    const hero = (await content.getPublishedSiteSnapshot())?.pages.home.sections.hero as Record<string, unknown>;
    expect(hero.media).toMatchObject({
      src: '/site/images/sanshi-hero-desktop-v1.webp',
      tabletLandscape: { src: '/site/images/sanshi-hero-tablet-landscape-v1.webp' },
      tabletPortrait: { src: '/site/images/sanshi-hero-tablet-portrait-v1.webp' },
      mobile: { src: '/site/images/sanshi-hero-mobile-v1.webp' }
    });
  });

  it('upgrades legacy homepage offer copy without replacing owner-authored draft values', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    const publishedSections = home.published!.sections as Record<string, Record<string, unknown>>;
    const draftSections = home.draft!.sections as Record<string, Record<string, unknown>>;
    const ownerDraftDescription = 'Owner-authored homepage guidance that must stay unchanged.';
    const legacyPublished = {
      ...home.published!,
      sections: {
        ...publishedSections,
        hero: {
          ...publishedSections.hero,
          eyebrow: 'Hallmark and HUID guidance',
          description: 'Fine gold, diamond and bridal jewellery, guided by verified value and a distinctly personal showroom experience.'
        },
        zeroMaking: {
          ...publishedSections.zeroMaking,
          comparisonAmount: 12000,
          description: 'Save at least Rs.12,000 on 10g gold jewellery, compared with another jeweller.'
        }
      }
    };
    const ownerDraft = {
      ...home.draft!,
      sections: {
        ...draftSections,
        hero: { ...draftSections.hero, description: ownerDraftDescription },
        zeroMaking: { ...draftSections.zeroMaking, comparisonAmount: 13500 }
      }
    };

    await db!.query(
      'UPDATE site_pages SET draft_content = $2, published_content = $3 WHERE slug = $1',
      ['home', JSON.stringify(ownerDraft), JSON.stringify(legacyPublished)]
    );
    await db!.query('UPDATE site_content_schema_state SET schema_version = 10 WHERE singleton_id = 1');
    await db!.closeDb();

    vi.resetModules();
    db = await import('../db.js');
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();

    const migrated = await content.getPublishedSiteSnapshot();
    const migratedHero = migrated?.pages.home.sections.hero as Record<string, unknown>;
    const migratedOffer = migrated?.pages.home.sections.zeroMaking as Record<string, unknown>;
    expect(migratedHero).toMatchObject({
      eyebrow: '',
      description: 'Fine gold, diamond and bridal jewellery, with personal guidance from the Sunaar showroom team.'
    });
    expect(migratedOffer).toMatchObject({
      comparisonAmount: 15000,
      description: 'Save up to Rs.15,000+ on 10g gold jewellery, compared to other jewellers.'
    });

    const migratedDraft = (await content.getWebsiteAdminBootstrap(owner)).pages.find((page) => page.slug === 'home')!.draft!;
    const migratedDraftSections = migratedDraft.sections as Record<string, Record<string, unknown>>;
    expect(migratedDraftSections.hero?.description).toBe(ownerDraftDescription);
    expect(migratedDraftSections.zeroMaking?.comparisonAmount).toBe(13500);
  });

  it('blocks a publish when a protected bot fact changes or prohibited public wording appears', async () => {
    await content!.updateSiteBusinessFactDraft(
      'tax.jewellery_gst',
      {
        label: 'Jewellery GST',
        category: 'policy',
        value: { amount: 18, unit: 'percent', text: 'Wrong test fixture' },
        isPublic: true,
        sharedWithBot: true
      },
      owner.id
    );
    const invalidFactPublish = await content!.publishSiteDraft(owner);
    expect(invalidFactPublish.published).toBe(false);
    expect(invalidFactPublish.validation.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ resourceKey: 'tax.jewellery_gst', level: 'error' })])
    );

    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const scheme = bootstrap.pages.find((page) => page.slug === 'gold-scheme')!;
    await content!.updateSitePageDraft(
      'gold-scheme',
      {
        ...scheme.draft!,
        sections: { ...scheme.draft!.sections, unsafeCopy: 'Join our lucky draw kitty.' }
      },
      owner.id
    );
    const validation = await content!.validateSiteDraft();
    expect(validation.valid).toBe(false);
    expect(validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ resourceKey: 'public_copy', field: 'wording', level: 'error' })
      ])
    );
  });

  it('blocks publishing when a protected public fact is disconnected from the bot', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const offer = bootstrap.businessFacts.find((fact) => fact.key === 'offer.zero_making')!;
    await content!.updateSiteBusinessFactDraft(
      offer.key,
      {
        label: offer.label,
        category: offer.category,
        value: offer.draft,
        isPublic: true,
        sharedWithBot: false
      },
      owner.id
    );

    const publication = await content!.publishSiteDraft(owner);
    expect(publication.published).toBe(false);
    expect(publication.validation.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          resourceKey: 'offer.zero_making',
          field: 'sharedWithBot',
          level: 'error'
        })
      ])
    );
  });

  it('blocks visible showrooms without a unique routing pincode', async () => {
    const preview = await content!.getDraftSitePreview();
    const missingPincode = structuredClone(preview.snapshot);
    missingPincode.stores[0] = { ...missingPincode.stores[0], pincode: null };
    const missingReport = await content!.validateSiteSnapshot(missingPincode);
    expect(missingReport.valid).toBe(false);
    expect(missingReport.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ resourceType: 'store', field: 'pincode', level: 'error' })
    ]));

    const duplicatePincode = structuredClone(preview.snapshot);
    duplicatePincode.stores[1] = { ...duplicatePincode.stores[1], pincode: duplicatePincode.stores[0].pincode };
    const duplicateReport = await content!.validateSiteSnapshot(duplicatePincode);
    expect(duplicateReport.valid).toBe(false);
    expect(duplicateReport.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ resourceKey: duplicatePincode.stores[1].key, field: 'pincode', level: 'error' })
    ]));
  });
});
