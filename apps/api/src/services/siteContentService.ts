import { createHash } from 'node:crypto';
import { query, withTransaction, type QueryResult, type QueryRow } from '../db.js';
import { AppError } from '../utils/errors.js';
import type { AuthUser } from '../types.js';
import { markPublishedSiteContentChanged } from './siteContentVersionSignal.js';
import { getSiteMediaFile } from './siteMediaService.js';
import {
  defaultSiteBusinessFacts,
  defaultSiteCollections,
  defaultSitePages,
  defaultSiteStores,
  legacySchema8PageSeo
} from './siteContentDefaults.js';
import {
  siteBusinessFactValueSchema,
  siteCollectionContentSchema,
  sitePageContentSchema,
  siteStoreContentSchema,
  type PublicSiteMediaAsset,
  type PublicSiteSnapshot,
  type SiteBusinessFactValue,
  type SiteCollectionContent,
  type SitePageContent,
  type SiteStoreContent,
  type SiteValidationIssue,
  type SiteValidationReport
} from './siteContentTypes.js';

type QueryExecutor = <T extends QueryRow = QueryRow>(text: string, params?: unknown[]) => Promise<QueryResult<T>>;

type PageRow = {
  id: string;
  slug: string;
  title: string;
  draft_content: string;
  published_content: string;
  draft_version: number;
  published_version: number;
  updated_at: string;
};

type CollectionRow = {
  id: string;
  slug: string;
  title: string;
  display_order: number;
  is_visible: number;
  draft_content: string;
  published_content: string;
  draft_version: number;
  published_version: number;
  updated_at: string;
};

type FactRow = {
  id: string;
  fact_key: string;
  category: string;
  label: string;
  draft_value: string;
  published_value: string;
  is_public: number;
  shared_with_bot: number;
  draft_version: number;
  published_version: number;
  updated_at: string;
};

type StoreRow = {
  id: string;
  store_key: string;
  display_order: number;
  is_visible: number;
  draft_content: string;
  published_content: string;
  draft_version: number;
  published_version: number;
  updated_at: string;
};

type MediaRow = {
  id: string;
  original_name: string;
  media_type: 'image' | 'video';
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  variants: string;
  alt_text: string;
  focal_x: number;
  focal_y: number;
  focal_mobile_x: number;
  focal_mobile_y: number;
  poster_asset_id: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
};

let seedPromise: Promise<void> | null = null;
const SITE_CONTENT_SCHEMA_VERSION = 11;

export async function ensureSiteContentSeed() {
  if (!seedPromise) {
    seedPromise = seedSiteContent().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

async function seedSiteContent() {
  await withTransaction(async (client) => {
    for (const [slug, content] of Object.entries(defaultSitePages)) {
      await client.query(
        `INSERT INTO site_pages(slug, title, draft_content, published_content, draft_version, published_version)
         VALUES($1,$2,$3,$3,1,1)
         ON CONFLICT(slug) DO NOTHING`,
        [slug, content.title, stringify(content)]
      );
    }

    for (const [index, content] of defaultSiteCollections.entries()) {
      await client.query(
        `INSERT INTO site_collections(
           slug, title, display_order, is_visible, draft_content, published_content, draft_version, published_version
         ) VALUES($1,$2,$3,1,$4,$4,1,1)
         ON CONFLICT(slug) DO NOTHING`,
        [content.slug, content.title, index, stringify(content)]
      );
    }

    for (const fact of defaultSiteBusinessFacts) {
      await client.query(
        `INSERT INTO site_business_facts(
           fact_key, category, label, draft_value, published_value, is_public, shared_with_bot,
           draft_version, published_version
         ) VALUES($1,$2,$3,$4,$4,$5,$6,1,1)
         ON CONFLICT(fact_key) DO NOTHING`,
        [fact.key, fact.category, fact.label, stringify(fact.value), fact.isPublic, fact.sharedWithBot]
      );
    }

    for (const [index, content] of defaultSiteStores.entries()) {
      await client.query(
        `INSERT INTO site_stores(
           store_key, display_order, is_visible, draft_content, published_content, draft_version, published_version
         ) VALUES($1,$2,1,$3,$3,1,1)
         ON CONFLICT(store_key) DO NOTHING`,
        [content.key, index, stringify(content)]
      );
    }

    await upgradeSitePageDrafts(client.query);

    const active = await client.query<{ active_publication_id: string | null }>(
      'SELECT active_publication_id FROM site_publication_state WHERE singleton_id = 1'
    );
    if (active.rows[0]?.active_publication_id) return;

    const publishedAt = new Date().toISOString();
    const snapshot = await buildSnapshot(client.query, 'published', 1, publishedAt);
    const validation = await validateSiteSnapshot(snapshot, client.query);
    if (!validation.valid) {
      throw new Error(`Default website content is invalid: ${validation.issues.map((issue) => issue.message).join('; ')}`);
    }
    const publication = await client.query<{ id: string }>(
      `INSERT INTO site_publications(
         version_number, snapshot, validation_report, change_summary, publication_kind
       ) VALUES(1,$1,$2,$3,'seed')
       RETURNING id`,
      [stringify(snapshot), stringify(validation), stringify({ seeded: true, pages: Object.keys(snapshot.pages) })]
    );
    const publicationId = publication.rows[0]?.id;
    if (!publicationId) throw new Error('Initial website publication could not be created.');
    await client.query(
      `INSERT INTO site_publication_state(singleton_id, active_publication_id, updated_at)
       VALUES(1,$1,datetime('now'))
       ON CONFLICT(singleton_id) DO UPDATE SET active_publication_id = excluded.active_publication_id, updated_at = excluded.updated_at`,
      [publicationId]
    );
    for (const pageRow of (await client.query<PageRow>('SELECT * FROM site_pages')).rows) {
      await client.query(
        `INSERT OR IGNORE INTO site_page_revisions(
           page_id, publication_id, version_number, content, revision_status
         ) VALUES($1,$2,$3,$4,'published')`,
        [pageRow.id, publicationId, pageRow.published_version, pageRow.published_content]
      );
    }
  });
}

async function upgradeSitePageDrafts(execute: QueryExecutor) {
  const state = await execute<{ schema_version: number }>(
    'SELECT schema_version FROM site_content_schema_state WHERE singleton_id = 1'
  );
  const currentVersion = Number(state.rows[0]?.schema_version ?? 0);
  if (currentVersion >= SITE_CONTENT_SCHEMA_VERSION) return;

  for (const [slug, defaults] of Object.entries(defaultSitePages)) {
    const result = await execute<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
    const row = result.rows[0];
    if (!row) continue;
    const currentDraft = parseJson<SitePageContent>(row.draft_content, defaults);
    const mergedDraft = slug === 'gold-scheme' && currentVersion < 7
      ? {
          ...defaults,
          isVisible: typeof currentDraft.isVisible === 'boolean' ? currentDraft.isVisible : defaults.isVisible
        }
      : mergeMissingContent(defaults, currentDraft) as SitePageContent;
    const serialized = stringify(mergedDraft);
    if (serialized === row.draft_content) continue;
    const nextVersion = Number(row.draft_version) + 1;
    await execute(
      `UPDATE site_pages
       SET title = $2, draft_content = $3, draft_version = $4, updated_at = datetime('now')
       WHERE slug = $1`,
      [slug, mergedDraft.title, serialized, nextVersion]
    );
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(page_id, version_number, content, revision_status)
       VALUES($1,$2,$3,'draft')`,
      [row.id, nextVersion, serialized]
    );
  }

  if (currentVersion < 7) {
    const publicName = defaultSiteBusinessFacts.find((fact) => fact.key === 'scheme.public_name');
    const officialTerms = defaultSiteBusinessFacts.find((fact) => fact.key === 'scheme.official_terms');
    if (publicName) {
      await execute(
        `UPDATE site_business_facts
         SET label = $2, draft_value = $3, published_value = $3, is_public = 1,
             shared_with_bot = 1, draft_version = draft_version + 1,
             published_version = published_version + 1, updated_at = datetime('now')
         WHERE fact_key = $1`,
        [publicName.key, publicName.label, stringify(publicName.value)]
      );
    }
    if (officialTerms) {
      await execute(
        `UPDATE site_business_facts
         SET label = $2, draft_value = $3, published_value = $3, is_public = 1,
             shared_with_bot = 1, updated_at = datetime('now')
         WHERE fact_key = $1`,
        [officialTerms.key, officialTerms.label, stringify(officialTerms.value)]
      );
    }
    await execute(
      `UPDATE site_business_facts
       SET is_public = 0, shared_with_bot = 0, updated_at = datetime('now')
       WHERE fact_key = 'scheme.stop_payment'`
    );
  }

  if (currentVersion > 0 && currentVersion < 8) {
    await upgradeStoreNetworkToSchema8(execute);
  }
  if (currentVersion > 0 && currentVersion < 9) {
    await upgradeSeoMetadataToSchema9(execute);
  }
  if (currentVersion > 0 && currentVersion < 10) {
    await upgradeHomeHeroToSchema10(execute);
  }
  if (currentVersion > 0 && currentVersion < 11) {
    await upgradeHomeOfferCopyToSchema11(execute);
  }

  await execute(
    `INSERT INTO site_content_schema_state(singleton_id, schema_version, updated_at)
     VALUES(1,$1,datetime('now'))
     ON CONFLICT(singleton_id) DO UPDATE SET schema_version = excluded.schema_version, updated_at = excluded.updated_at`,
    [SITE_CONTENT_SCHEMA_VERSION]
  );
}

async function upgradeStoreNetworkToSchema8(execute: QueryExecutor) {
  const noida = defaultSiteStores.find((store) => store.key === 'noida');
  if (!noida) throw new Error('Schema 8 requires the canonical Noida showroom record.');

  await execute(
    `INSERT INTO site_stores(
       store_key, display_order, is_visible, draft_content, published_content, draft_version, published_version
     ) VALUES($1,$2,1,$3,$3,1,1)
     ON CONFLICT(store_key) DO UPDATE SET
       display_order = excluded.display_order,
       is_visible = 1,
       draft_content = excluded.draft_content,
       published_content = excluded.published_content,
       draft_version = site_stores.draft_version + 1,
       published_version = site_stores.published_version + 1,
       updated_at = datetime('now')`,
    [noida.key, defaultSiteStores.findIndex((store) => store.key === noida.key), stringify(noida)]
  );

  for (const [displayOrder, store] of defaultSiteStores.entries()) {
    await execute(
      `UPDATE site_stores
       SET display_order = $2, updated_at = datetime('now')
       WHERE store_key = $1`,
      [store.key, displayOrder]
    );
  }

  for (const slug of ['home', 'stores', 'contact', 'loyalty', 'blog']) {
    const result = await execute<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
    const row = result.rows[0];
    const defaults = defaultSitePages[slug];
    if (!row || !defaults) continue;

    const draft = migrateSchema8PageContent(slug, parseJson(row.draft_content, defaults));
    const published = migrateSchema8PageContent(slug, parseJson(row.published_content, defaults));
    const serializedDraft = stringify(draft);
    const serializedPublished = stringify(published);
    const draftChanged = serializedDraft !== row.draft_content;
    const publishedChanged = serializedPublished !== row.published_content;
    if (!draftChanged && !publishedChanged) continue;

    const draftVersion = Number(row.draft_version) + (draftChanged ? 1 : 0);
    const publishedVersion = Number(row.published_version) + (publishedChanged ? 1 : 0);
    await execute(
      `UPDATE site_pages
       SET draft_content = $2, published_content = $3, draft_version = $4,
           published_version = $5, updated_at = datetime('now')
       WHERE slug = $1`,
      [slug, serializedDraft, serializedPublished, draftVersion, publishedVersion]
    );
    if (draftChanged) {
      await execute(
        `INSERT OR IGNORE INTO site_page_revisions(page_id, version_number, content, revision_status)
         VALUES($1,$2,$3,'draft')`,
        [row.id, draftVersion, serializedDraft]
      );
    }
  }

  const active = await execute<{ id: string; snapshot: string }>(
    `SELECT publication.id, publication.snapshot
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  if (!active.rows[0]) return;

  const versionResult = await execute<{ next_version: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  const publishedAt = new Date().toISOString();
  const snapshot = await buildSnapshot(execute, 'published', version, publishedAt);
  const validation = await validateSiteSnapshot(snapshot, execute);
  if (!validation.valid) {
    throw new Error(`Schema 8 website migration is invalid: ${validation.issues.map((issue) => issue.message).join('; ')}`);
  }
  const previousSnapshot = parseJson<PublicSiteSnapshot | null>(active.rows[0].snapshot, null);
  const changeSummary = summarizeChanges(previousSnapshot, snapshot);
  const publication = await execute<{ id: string }>(
    `INSERT INTO site_publications(
       version_number, snapshot, validation_report, change_summary, source_publication_id,
       publication_kind, published_at
     ) VALUES($1,$2,$3,$4,$5,'publish',$6)
     RETURNING id`,
    [version, stringify(snapshot), stringify(validation), stringify(changeSummary), active.rows[0].id, publishedAt]
  );
  const publicationId = publication.rows[0]?.id;
  if (!publicationId) throw new Error('Schema 8 website publication could not be created.');
  await execute(
    `UPDATE site_publication_state
     SET active_publication_id = $1, updated_at = datetime('now')
     WHERE singleton_id = 1`,
    [publicationId]
  );
  for (const pageRow of (await execute<PageRow>('SELECT * FROM site_pages')).rows) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(
         page_id, publication_id, version_number, content, revision_status
       ) VALUES($1,$2,$3,$4,'published')`,
      [pageRow.id, publicationId, pageRow.published_version, pageRow.published_content]
    );
  }
}

function migrateSchema8PageContent(slug: string, content: SitePageContent): SitePageContent {
  const next = parseJson<SitePageContent>(stringify(content), content);
  const sections = next.sections as Record<string, Record<string, unknown>>;

  if (slug === 'home') {
    const showroomStory = sections.showroomStory;
    if (showroomStory?.heading === 'Six verified showrooms. One warm welcome.') {
      showroomStory.heading = 'Seven verified showrooms. One warm welcome.';
    }
    if (showroomStory?.description === 'Choose Chandigarh, Manimajra, Delhi or Jaipur for a verified address, phone number and current timing.') {
      showroomStory.description = 'Choose Chandigarh, Manimajra, Delhi NCR or Jaipur for a verified address, phone number and current timing.';
    }
  }
  if (slug === 'stores' && sections.hero?.heading === 'Six destinations. One personal welcome.') {
    sections.hero.heading = 'Seven destinations. One personal welcome.';
  }
  if (slug === 'contact' && sections.locations?.heading === 'Six places to meet Sunaar.') {
    sections.locations.heading = 'Seven places to meet Sunaar.';
  }
  if (slug === 'loyalty' && sections.membership) {
    sections.membership.officialUrl = '/contact';
  }
  if (slug === 'blog' && sections.articles) {
    const defaults = defaultSitePages.blog.sections.articles as Record<string, Record<string, unknown>>;
    for (const key of ['first', 'second', 'third']) {
      const article = sections.articles[key] as Record<string, unknown> | undefined;
      if (article && defaults[key]) article.href = defaults[key].href;
    }
  }
  return next;
}

async function upgradeSeoMetadataToSchema9(execute: QueryExecutor) {
  let publishedContentChanged = false;

  for (const [slug, defaults] of Object.entries(defaultSitePages)) {
    const legacySeo = legacySchema8PageSeo[slug];
    if (!legacySeo) continue;

    const result = await execute<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
    const row = result.rows[0];
    if (!row) continue;

    const draft = migrateSchema9PageSeo(slug, parseJson(row.draft_content, defaults));
    const published = migrateSchema9PageSeo(slug, parseJson(row.published_content, defaults));
    const serializedDraft = stringify(draft);
    const serializedPublished = stringify(published);
    const draftChanged = serializedDraft !== row.draft_content;
    const publishedChanged = serializedPublished !== row.published_content;
    if (!draftChanged && !publishedChanged) continue;

    const draftVersion = Number(row.draft_version) + (draftChanged ? 1 : 0);
    const publishedVersion = Number(row.published_version) + (publishedChanged ? 1 : 0);
    await execute(
      `UPDATE site_pages
       SET draft_content = $2, published_content = $3, draft_version = $4,
           published_version = $5, updated_at = datetime('now')
       WHERE slug = $1`,
      [slug, serializedDraft, serializedPublished, draftVersion, publishedVersion]
    );
    if (draftChanged) {
      await execute(
        `INSERT OR IGNORE INTO site_page_revisions(page_id, version_number, content, revision_status)
         VALUES($1,$2,$3,'draft')`,
        [row.id, draftVersion, serializedDraft]
      );
    }
    publishedContentChanged ||= publishedChanged;
  }

  if (!publishedContentChanged) return;

  const active = await execute<{ id: string }>(
    `SELECT publication.id
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  if (!active.rows[0]) return;

  const versionResult = await execute<{ next_version: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  const publishedAt = new Date().toISOString();
  const snapshot = await buildSnapshot(execute, 'published', version, publishedAt);
  const validation = await validateSiteSnapshot(snapshot, execute);
  if (!validation.valid) {
    throw new Error(`Schema 9 SEO migration is invalid: ${validation.issues.map((issue) => issue.message).join('; ')}`);
  }
  const publication = await execute<{ id: string }>(
    `INSERT INTO site_publications(
       version_number, snapshot, validation_report, change_summary, source_publication_id,
       publication_kind, published_at
     ) VALUES($1,$2,$3,$4,$5,'publish',$6)
     RETURNING id`,
    [
      version,
      stringify(snapshot),
      stringify(validation),
      stringify({ migration: 'schema-9-seo-metadata' }),
      active.rows[0].id,
      publishedAt
    ]
  );
  const publicationId = publication.rows[0]?.id;
  if (!publicationId) throw new Error('Schema 9 SEO publication could not be created.');
  await execute(
    `UPDATE site_publication_state
     SET active_publication_id = $1, updated_at = datetime('now')
     WHERE singleton_id = 1`,
    [publicationId]
  );
  for (const pageRow of (await execute<PageRow>('SELECT * FROM site_pages')).rows) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(
         page_id, publication_id, version_number, content, revision_status
       ) VALUES($1,$2,$3,$4,'published')`,
      [pageRow.id, publicationId, pageRow.published_version, pageRow.published_content]
    );
  }
}

function migrateSchema9PageSeo(slug: string, content: SitePageContent): SitePageContent {
  const legacySeo = legacySchema8PageSeo[slug];
  const defaults = defaultSitePages[slug];
  if (!legacySeo || !defaults) return content;

  const next = parseJson<SitePageContent>(stringify(content), content);
  if (next.seo.title === legacySeo.title) next.seo.title = defaults.seo.title;
  if (next.seo.description === legacySeo.description) next.seo.description = defaults.seo.description;
  return next;
}

async function upgradeHomeHeroToSchema10(execute: QueryExecutor) {
  const slug = 'home';
  const defaults = defaultSitePages[slug];
  const result = await execute<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
  const row = result.rows[0];
  if (!row || !defaults) return;

  const migrate = (content: SitePageContent) => {
    const next = parseJson<SitePageContent>(stringify(content), content);
    const sections = next.sections as Record<string, Record<string, unknown>>;
    const hero = sections.hero;
    const media = hero?.media && typeof hero.media === 'object' && !Array.isArray(hero.media)
      ? hero.media as Record<string, unknown>
      : null;
    if (media?.src !== '/site/images/editorial-hero.webp' || media.assetId) return next;
    hero.media = (defaults.sections.hero as Record<string, unknown>).media;
    return next;
  };

  const draft = migrate(parseJson(row.draft_content, defaults));
  const published = migrate(parseJson(row.published_content, defaults));
  const serializedDraft = stringify(draft);
  const serializedPublished = stringify(published);
  const draftChanged = serializedDraft !== row.draft_content;
  const publishedChanged = serializedPublished !== row.published_content;
  if (!draftChanged && !publishedChanged) return;

  const draftVersion = Number(row.draft_version) + (draftChanged ? 1 : 0);
  const publishedVersion = Number(row.published_version) + (publishedChanged ? 1 : 0);
  await execute(
    `UPDATE site_pages
     SET draft_content = $2, published_content = $3, draft_version = $4,
         published_version = $5, updated_at = datetime('now')
     WHERE slug = $1`,
    [slug, serializedDraft, serializedPublished, draftVersion, publishedVersion]
  );
  if (draftChanged) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(page_id, version_number, content, revision_status)
       VALUES($1,$2,$3,'draft')`,
      [row.id, draftVersion, serializedDraft]
    );
  }
  if (!publishedChanged) return;

  const active = await execute<{ id: string }>(
    `SELECT publication.id
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  if (!active.rows[0]) return;

  const versionResult = await execute<{ next_version: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  const publishedAt = new Date().toISOString();
  const snapshot = await buildSnapshot(execute, 'published', version, publishedAt);
  const validation = await validateSiteSnapshot(snapshot, execute);
  if (!validation.valid) {
    throw new Error(`Schema 10 home hero migration is invalid: ${validation.issues.map((issue) => issue.message).join('; ')}`);
  }
  const publication = await execute<{ id: string }>(
    `INSERT INTO site_publications(
       version_number, snapshot, validation_report, change_summary, source_publication_id,
       publication_kind, published_at
     ) VALUES($1,$2,$3,$4,$5,'publish',$6)
     RETURNING id`,
    [
      version,
      stringify(snapshot),
      stringify(validation),
      stringify({ migration: 'schema-10-responsive-sanshi-home-hero' }),
      active.rows[0].id,
      publishedAt
    ]
  );
  const publicationId = publication.rows[0]?.id;
  if (!publicationId) throw new Error('Schema 10 home hero publication could not be created.');
  await execute(
    `UPDATE site_publication_state
     SET active_publication_id = $1, updated_at = datetime('now')
     WHERE singleton_id = 1`,
    [publicationId]
  );
  for (const pageRow of (await execute<PageRow>('SELECT * FROM site_pages')).rows) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(
         page_id, publication_id, version_number, content, revision_status
       ) VALUES($1,$2,$3,$4,'published')`,
      [pageRow.id, publicationId, pageRow.published_version, pageRow.published_content]
    );
  }
}

async function upgradeHomeOfferCopyToSchema11(execute: QueryExecutor) {
  const slug = 'home';
  const defaults = defaultSitePages[slug];
  const result = await execute<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
  const row = result.rows[0];
  if (!row || !defaults) return;

  const migrate = (content: SitePageContent) => {
    const next = parseJson<SitePageContent>(stringify(content), content);
    const sections = next.sections as Record<string, Record<string, unknown>>;
    const defaultSections = defaults.sections as Record<string, Record<string, unknown>>;
    const hero = sections.hero;
    const zeroMaking = sections.zeroMaking;

    if (hero?.eyebrow === 'Hallmark and HUID guidance') {
      hero.eyebrow = defaultSections.hero?.eyebrow ?? '';
    }
    if (hero?.description === 'Fine gold, diamond and bridal jewellery, guided by verified value and a distinctly personal showroom experience.') {
      hero.description = defaultSections.hero?.description;
    }
    if (zeroMaking?.comparisonAmount === 12000) {
      zeroMaking.comparisonAmount = defaultSections.zeroMaking?.comparisonAmount;
    }
    if (zeroMaking?.description === 'Save at least Rs.12,000 on 10g gold jewellery, compared with another jeweller.') {
      zeroMaking.description = defaultSections.zeroMaking?.description;
    }
    return next;
  };

  const draft = migrate(parseJson(row.draft_content, defaults));
  const published = migrate(parseJson(row.published_content, defaults));
  const serializedDraft = stringify(draft);
  const serializedPublished = stringify(published);
  const draftChanged = serializedDraft !== row.draft_content;
  const publishedChanged = serializedPublished !== row.published_content;
  if (!draftChanged && !publishedChanged) return;

  const draftVersion = Number(row.draft_version) + (draftChanged ? 1 : 0);
  const publishedVersion = Number(row.published_version) + (publishedChanged ? 1 : 0);
  await execute(
    `UPDATE site_pages
     SET draft_content = $2, published_content = $3, draft_version = $4,
         published_version = $5, updated_at = datetime('now')
     WHERE slug = $1`,
    [slug, serializedDraft, serializedPublished, draftVersion, publishedVersion]
  );
  if (draftChanged) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(page_id, version_number, content, revision_status)
       VALUES($1,$2,$3,'draft')`,
      [row.id, draftVersion, serializedDraft]
    );
  }
  if (!publishedChanged) return;

  const active = await execute<{ id: string }>(
    `SELECT publication.id
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  if (!active.rows[0]) return;

  const versionResult = await execute<{ next_version: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
  );
  const version = Number(versionResult.rows[0]?.next_version ?? 1);
  const publishedAt = new Date().toISOString();
  const snapshot = await buildSnapshot(execute, 'published', version, publishedAt);
  const validation = await validateSiteSnapshot(snapshot, execute);
  if (!validation.valid) {
    throw new Error(`Schema 11 home offer migration is invalid: ${validation.issues.map((issue) => issue.message).join('; ')}`);
  }
  const publication = await execute<{ id: string }>(
    `INSERT INTO site_publications(
       version_number, snapshot, validation_report, change_summary, source_publication_id,
       publication_kind, published_at
     ) VALUES($1,$2,$3,$4,$5,'publish',$6)
     RETURNING id`,
    [
      version,
      stringify(snapshot),
      stringify(validation),
      stringify({ migration: 'schema-11-home-offer-copy' }),
      active.rows[0].id,
      publishedAt
    ]
  );
  const publicationId = publication.rows[0]?.id;
  if (!publicationId) throw new Error('Schema 11 home offer publication could not be created.');
  await execute(
    `UPDATE site_publication_state
     SET active_publication_id = $1, updated_at = datetime('now')
     WHERE singleton_id = 1`,
    [publicationId]
  );
  for (const pageRow of (await execute<PageRow>('SELECT * FROM site_pages')).rows) {
    await execute(
      `INSERT OR IGNORE INTO site_page_revisions(
         page_id, publication_id, version_number, content, revision_status
       ) VALUES($1,$2,$3,$4,'published')`,
      [pageRow.id, publicationId, pageRow.published_version, pageRow.published_content]
    );
  }
}

function mergeMissingContent(defaultValue: unknown, currentValue: unknown): unknown {
  if (currentValue === undefined) return defaultValue;
  if (Array.isArray(defaultValue)) return Array.isArray(currentValue) ? currentValue : defaultValue;
  if (
    defaultValue &&
    currentValue &&
    typeof defaultValue === 'object' &&
    typeof currentValue === 'object' &&
    !Array.isArray(currentValue)
  ) {
    const defaults = defaultValue as Record<string, unknown>;
    const current = currentValue as Record<string, unknown>;
    return Object.fromEntries(
      Array.from(new Set([...Object.keys(defaults), ...Object.keys(current)]))
        .map((key) => [key, mergeMissingContent(defaults[key], current[key])])
    );
  }
  return currentValue;
}

export async function getWebsiteAdminBootstrap(user: AuthUser) {
  await ensureSiteContentSeed();
  const [pages, collections, facts, stores, media, publications, audits, active] = await Promise.all([
    query<PageRow>('SELECT * FROM site_pages ORDER BY slug'),
    query<CollectionRow>('SELECT * FROM site_collections ORDER BY display_order, title'),
    query<FactRow>('SELECT * FROM site_business_facts ORDER BY category, fact_key'),
    query<StoreRow>('SELECT * FROM site_stores ORDER BY display_order, store_key'),
    query<MediaRow>('SELECT * FROM site_media_assets WHERE is_active = true ORDER BY created_at DESC LIMIT 500'),
    query<PublicationListRow>(publicationListSql),
    query<WebsiteAuditRow>(websiteAuditListSql),
    query<{ active_publication_id: string | null }>(
      'SELECT active_publication_id FROM site_publication_state WHERE singleton_id = 1'
    )
  ]);

  return {
    capabilities: {
      canRead: user.accessRank >= 1,
      canEditDrafts: user.accessRank >= 2,
      canUploadMedia: user.accessRank >= 2,
      canPublish: user.accessRank >= 3,
      canRollback: user.accessRank >= 3
    },
    activePublicationId: active.rows[0]?.active_publication_id ?? null,
    hasUnpublishedChanges: [
      ...pages.rows.map((row) => row.draft_content !== row.published_content),
      ...collections.rows.map((row) => row.draft_content !== row.published_content || row.draft_version !== row.published_version),
      ...facts.rows.map((row) => row.draft_value !== row.published_value || row.draft_version !== row.published_version),
      ...stores.rows.map((row) => row.draft_content !== row.published_content || row.draft_version !== row.published_version)
    ].some(Boolean),
    pages: pages.rows.map(toAdminPage),
    collections: collections.rows.map(toAdminCollection),
    businessFacts: facts.rows.map(toAdminFact),
    stores: stores.rows.map(toAdminStore),
    media: media.rows.map(toAdminMedia),
    publications: publications.rows.map(toPublicationListItem),
    auditTrail: audits.rows.map(toWebsiteAuditItem)
  };
}

export async function getPublishedSiteSnapshot(): Promise<PublicSiteSnapshot | null> {
  await ensureSiteContentSeed();
  const result = await query<{ snapshot: string }>(
    `SELECT publication.snapshot
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  return result.rows[0] ? parseJson<PublicSiteSnapshot | null>(result.rows[0].snapshot, null) : null;
}

export async function getDraftSitePreview() {
  await ensureSiteContentSeed();
  const versionResult = await query<{ next_version: number }>(
    'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
  );
  const snapshot = await buildSnapshot(query, 'draft', Number(versionResult.rows[0]?.next_version ?? 1), new Date().toISOString());
  return {
    snapshot: toInternalPreviewSnapshot(snapshot),
    validation: await validateSiteSnapshot(snapshot, query)
  };
}

export async function updateSitePageDraft(slug: string, content: SitePageContent, userId: string) {
  const validated = sitePageContentSchema.parse(content);
  await ensureSiteContentSeed();
  return withTransaction(async (client) => {
    const current = await client.query<PageRow>('SELECT * FROM site_pages WHERE slug = $1', [slug]);
    if (!current.rows[0]) throw new AppError(404, 'Website page not found.', 'SITE_PAGE_NOT_FOUND');
    const nextVersion = Number(current.rows[0].draft_version) + 1;
    const updated = await client.query<PageRow>(
      `UPDATE site_pages
       SET title = $2, draft_content = $3, draft_version = $4, draft_updated_by = $5, updated_at = datetime('now')
       WHERE slug = $1
       RETURNING *`,
      [slug, validated.title, stringify(validated), nextVersion, userId]
    );
    await client.query(
      `INSERT INTO site_page_revisions(page_id, version_number, content, revision_status, created_by)
       VALUES($1,$2,$3,'draft',$4)`,
      [current.rows[0].id, nextVersion, stringify(validated), userId]
    );
    await insertAudit(client.query, userId, 'website.page_draft.updated', 'site_page', current.rows[0].id, {
      slug,
      version: nextVersion,
      changes: auditValueChanges(parseJson(current.rows[0].draft_content, {}), validated)
    });
    return toAdminPage(updated.rows[0]);
  });
}

export async function updateSiteCollectionDraft(
  slug: string,
  input: { content: SiteCollectionContent; displayOrder: number; isVisible: boolean },
  userId: string
) {
  const validated = siteCollectionContentSchema.parse({ ...input.content, slug });
  await ensureSiteContentSeed();
  return withTransaction(async (client) => {
    const current = await client.query<CollectionRow>('SELECT * FROM site_collections WHERE slug = $1', [slug]);
    if (!current.rows[0]) throw new AppError(404, 'Website collection not found.', 'SITE_COLLECTION_NOT_FOUND');
    const nextVersion = Number(current.rows[0].draft_version) + 1;
    const updated = await client.query<CollectionRow>(
      `UPDATE site_collections
       SET title = $2, display_order = $3, is_visible = $4, draft_content = $5,
           draft_version = $6, draft_updated_by = $7, updated_at = datetime('now')
       WHERE slug = $1
       RETURNING *`,
      [slug, validated.title, input.displayOrder, input.isVisible, stringify(validated), nextVersion, userId]
    );
    await insertAudit(client.query, userId, 'website.collection_draft.updated', 'site_collection', current.rows[0].id, {
      slug,
      version: nextVersion,
      changes: auditValueChanges(
        {
          content: parseJson(current.rows[0].draft_content, {}),
          displayOrder: Number(current.rows[0].display_order),
          isVisible: Boolean(current.rows[0].is_visible)
        },
        { content: validated, displayOrder: input.displayOrder, isVisible: input.isVisible }
      )
    });
    return toAdminCollection(updated.rows[0]);
  });
}

export async function createSiteCollectionDraft(
  input: { content: SiteCollectionContent; displayOrder: number; isVisible: boolean },
  userId: string
) {
  const validated = siteCollectionContentSchema.parse(input.content);
  await ensureSiteContentSeed();
  try {
    return await withTransaction(async (client) => {
      const result = await client.query<CollectionRow>(
        `INSERT INTO site_collections(
           slug, title, display_order, is_visible, draft_content, published_content,
           draft_version, published_version, draft_updated_by
         ) VALUES($1,$2,$3,$4,$5,'{}',1,0,$6)
         RETURNING *`,
        [validated.slug, validated.title, input.displayOrder, input.isVisible, stringify(validated), userId]
      );
      await insertAudit(client.query, userId, 'website.collection_draft.created', 'site_collection', result.rows[0].id, {
        slug: validated.slug,
        changes: auditValueChanges(null, {
          content: validated,
          displayOrder: input.displayOrder,
          isVisible: input.isVisible
        })
      });
      return toAdminCollection(result.rows[0]);
    });
  } catch (error) {
    if (/unique/i.test(error instanceof Error ? error.message : String(error))) {
      throw new AppError(409, 'A collection with this slug already exists.', 'SITE_COLLECTION_EXISTS');
    }
    throw error;
  }
}

export async function updateSiteBusinessFactDraft(
  factKey: string,
  input: {
    label: string;
    category: string;
    value: SiteBusinessFactValue;
    isPublic: boolean;
    sharedWithBot: boolean;
  },
  userId: string
) {
  const value = siteBusinessFactValueSchema.parse(input.value);
  await ensureSiteContentSeed();
  return withTransaction(async (client) => {
    const current = await client.query<FactRow>('SELECT * FROM site_business_facts WHERE fact_key = $1', [factKey]);
    if (!current.rows[0]) throw new AppError(404, 'Business fact not found.', 'SITE_FACT_NOT_FOUND');
    const result = await client.query<FactRow>(
      `UPDATE site_business_facts
       SET label = $2, category = $3, draft_value = $4, is_public = $5, shared_with_bot = $6,
           draft_version = draft_version + 1, draft_updated_by = $7, updated_at = datetime('now')
       WHERE fact_key = $1
       RETURNING *`,
      [factKey, input.label, input.category, stringify(value), input.isPublic, input.sharedWithBot, userId]
    );
    if (!result.rows[0]) throw new AppError(404, 'Business fact not found.', 'SITE_FACT_NOT_FOUND');
    await insertAudit(client.query, userId, 'website.business_fact_draft.updated', 'site_business_fact', result.rows[0].id, {
      factKey,
      changes: auditValueChanges(
        {
          label: current.rows[0].label,
          category: current.rows[0].category,
          value: parseJson(current.rows[0].draft_value, {}),
          isPublic: Boolean(current.rows[0].is_public),
          sharedWithBot: Boolean(current.rows[0].shared_with_bot)
        },
        { label: input.label, category: input.category, value, isPublic: input.isPublic, sharedWithBot: input.sharedWithBot }
      )
    });
    return toAdminFact(result.rows[0]);
  });
}

export async function updateSiteStoreDraft(
  storeKey: string,
  input: { content: SiteStoreContent; displayOrder: number; isVisible: boolean },
  userId: string
) {
  const content = siteStoreContentSchema.parse({ ...input.content, key: storeKey });
  await ensureSiteContentSeed();
  return withTransaction(async (client) => {
    const current = await client.query<StoreRow>('SELECT * FROM site_stores WHERE store_key = $1', [storeKey]);
    if (!current.rows[0]) throw new AppError(404, 'Store not found.', 'SITE_STORE_NOT_FOUND');
    const result = await client.query<StoreRow>(
      `UPDATE site_stores
       SET display_order = $2, is_visible = $3, draft_content = $4, draft_version = draft_version + 1,
           draft_updated_by = $5, updated_at = datetime('now')
       WHERE store_key = $1
       RETURNING *`,
      [storeKey, input.displayOrder, input.isVisible, stringify(content), userId]
    );
    if (!result.rows[0]) throw new AppError(404, 'Store not found.', 'SITE_STORE_NOT_FOUND');
    await insertAudit(client.query, userId, 'website.store_draft.updated', 'site_store', result.rows[0].id, {
      storeKey,
      changes: auditValueChanges(
        {
          content: parseJson(current.rows[0].draft_content, {}),
          displayOrder: Number(current.rows[0].display_order),
          isVisible: Boolean(current.rows[0].is_visible)
        },
        { content, displayOrder: input.displayOrder, isVisible: input.isVisible }
      )
    });
    return toAdminStore(result.rows[0]);
  });
}

export async function createSiteStoreDraft(
  input: { content: SiteStoreContent; displayOrder: number; isVisible: boolean },
  userId: string
) {
  const content = siteStoreContentSchema.parse(input.content);
  await ensureSiteContentSeed();
  try {
    return await withTransaction(async (client) => {
      const result = await client.query<StoreRow>(
        `INSERT INTO site_stores(
           store_key, display_order, is_visible, draft_content, published_content,
           draft_version, published_version, draft_updated_by
         ) VALUES($1,$2,$3,$4,'{}',1,0,$5)
         RETURNING *`,
        [content.key, input.displayOrder, input.isVisible, stringify(content), userId]
      );
      await insertAudit(client.query, userId, 'website.store_draft.created', 'site_store', result.rows[0].id, {
        storeKey: content.key,
        changes: auditValueChanges(null, {
          content,
          displayOrder: input.displayOrder,
          isVisible: input.isVisible
        })
      });
      return toAdminStore(result.rows[0]);
    });
  } catch (error) {
    if (/unique/i.test(error instanceof Error ? error.message : String(error))) {
      throw new AppError(409, 'A store with this key already exists.', 'SITE_STORE_EXISTS');
    }
    throw error;
  }
}

export async function validateSiteDraft() {
  const { snapshot } = await getDraftSitePreview();
  return validateSiteSnapshot(snapshot, query);
}

export async function publishSiteDraft(user: AuthUser) {
  if (user.accessRank < 3) throw new AppError(403, 'Owner or administrator permission is required.', 'FORBIDDEN');
  await ensureSiteContentSeed();
  const result = await withTransaction(async (client) => {
    const versionResult = await client.query<{ next_version: number }>(
      'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
    );
    const version = Number(versionResult.rows[0]?.next_version ?? 1);
    const publishedAt = new Date().toISOString();
    const snapshot = await buildSnapshot(client.query, 'draft', version, publishedAt);
    const validation = await validateSiteSnapshot(snapshot, client.query);
    if (!validation.valid) return { published: false as const, validation };

    const active = await client.query<{ id: string; snapshot: string }>(
      `SELECT publication.id, publication.snapshot
       FROM site_publication_state state
       JOIN site_publications publication ON publication.id = state.active_publication_id
       WHERE state.singleton_id = 1`
    );
    const previousSnapshot = active.rows[0] ? parseJson<PublicSiteSnapshot | null>(active.rows[0].snapshot, null) : null;
    const changeSummary = summarizeChanges(previousSnapshot, snapshot);
    const publication = await client.query<{ id: string }>(
      `INSERT INTO site_publications(
         version_number, snapshot, validation_report, change_summary, source_publication_id,
         publication_kind, published_by, published_at
       ) VALUES($1,$2,$3,$4,$5,'publish',$6,$7)
       RETURNING id`,
      [version, stringify(snapshot), stringify(validation), stringify(changeSummary), active.rows[0]?.id ?? null, user.id, publishedAt]
    );
    const publicationId = publication.rows[0]?.id;
    if (!publicationId) throw new Error('Website publication could not be created.');

    await client.query(
      `UPDATE site_pages
       SET published_content = draft_content, published_version = draft_version, updated_at = datetime('now')`
    );
    await client.query(
      `UPDATE site_collections
       SET published_content = draft_content, published_version = draft_version, updated_at = datetime('now')`
    );
    await client.query(
      `UPDATE site_business_facts
       SET published_value = draft_value, published_version = draft_version, updated_at = datetime('now')`
    );
    await client.query(
      `UPDATE site_stores
       SET published_content = draft_content, published_version = draft_version, updated_at = datetime('now')`
    );
    await client.query(
      `UPDATE site_publication_state
       SET active_publication_id = $1, updated_at = datetime('now')
       WHERE singleton_id = 1`,
      [publicationId]
    );
    const pages = await client.query<PageRow>('SELECT * FROM site_pages');
    for (const pageRow of pages.rows) {
      await client.query(
        `INSERT OR IGNORE INTO site_page_revisions(
           page_id, publication_id, version_number, content, revision_status, created_by
         ) VALUES($1,$2,$3,$4,'published',$5)`,
        [pageRow.id, publicationId, pageRow.draft_version, pageRow.draft_content, user.id]
      );
    }
    await insertAudit(client.query, user.id, 'website.published', 'site_publication', publicationId, {
      version,
      changeSummary,
      validationHash: hashJson(validation)
    });
    return { published: true as const, publicationId, version, snapshot, validation, changeSummary };
  });
  if (result.published) markPublishedSiteContentChanged();
  return result;
}

export async function rollbackSitePublication(sourcePublicationId: string, user: AuthUser) {
  if (user.accessRank < 3) throw new AppError(403, 'Owner or administrator permission is required.', 'FORBIDDEN');
  await ensureSiteContentSeed();
  const result = await withTransaction(async (client) => {
    const source = await client.query<{ id: string; version_number: number; snapshot: string }>(
      'SELECT id, version_number, snapshot FROM site_publications WHERE id = $1',
      [sourcePublicationId]
    );
    if (!source.rows[0]) throw new AppError(404, 'Website version not found.', 'SITE_PUBLICATION_NOT_FOUND');
    const sourceSnapshot = parseJson<PublicSiteSnapshot | null>(source.rows[0].snapshot, null);
    if (!sourceSnapshot) throw new AppError(409, 'Website version is unreadable.', 'SITE_PUBLICATION_INVALID');

    const nextVersionResult = await client.query<{ next_version: number }>(
      'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM site_publications'
    );
    const version = Number(nextVersionResult.rows[0]?.next_version ?? 1);
    const restoredSnapshot: PublicSiteSnapshot = {
      ...sourceSnapshot,
      version,
      publishedAt: new Date().toISOString()
    };
    const validation = await validateSiteSnapshot(restoredSnapshot, client.query);
    if (!validation.valid) return { rolledBack: false as const, validation };

    await applySnapshotToDraftAndPublished(client.query, restoredSnapshot, user.id);
    const publication = await client.query<{ id: string }>(
      `INSERT INTO site_publications(
         version_number, snapshot, validation_report, change_summary, source_publication_id,
         publication_kind, published_by, published_at
       ) VALUES($1,$2,$3,$4,$5,'rollback',$6,$7)
       RETURNING id`,
      [
        version,
        stringify(restoredSnapshot),
        stringify(validation),
        stringify({ rolledBackFromVersion: source.rows[0].version_number }),
        sourcePublicationId,
        user.id,
        restoredSnapshot.publishedAt
      ]
    );
    const publicationId = publication.rows[0]?.id;
    if (!publicationId) throw new Error('Rollback publication could not be created.');
    await client.query(
      `UPDATE site_publication_state
       SET active_publication_id = $1, updated_at = datetime('now')
       WHERE singleton_id = 1`,
      [publicationId]
    );
    await insertAudit(client.query, user.id, 'website.rolled_back', 'site_publication', publicationId, {
      version,
      sourcePublicationId,
      sourceVersion: source.rows[0].version_number
    });
    return { rolledBack: true as const, publicationId, version, snapshot: restoredSnapshot, validation };
  });
  if (result.rolledBack) markPublishedSiteContentChanged();
  return result;
}

async function applySnapshotToDraftAndPublished(execute: QueryExecutor, snapshot: PublicSiteSnapshot, userId: string) {
  for (const [slug, content] of Object.entries(snapshot.pages)) {
    await execute(
      `INSERT INTO site_pages(
         slug, title, draft_content, published_content, draft_version, published_version, draft_updated_by, updated_at
       ) VALUES($1,$2,$3,$3,1,1,$4,datetime('now'))
       ON CONFLICT(slug) DO UPDATE SET
         title = excluded.title,
         draft_content = excluded.draft_content,
         published_content = excluded.published_content,
         draft_version = site_pages.draft_version + 1,
         published_version = site_pages.draft_version + 1,
         draft_updated_by = excluded.draft_updated_by,
         updated_at = excluded.updated_at`,
      [slug, content.title, stringify(content), userId]
    );
  }

  await execute('UPDATE site_collections SET is_visible = false');
  for (const [index, content] of snapshot.collections.entries()) {
    const displayOrder = content.displayOrder ?? index;
    const isVisible = content.isVisible ?? true;
    await execute(
      `INSERT INTO site_collections(
         slug, title, display_order, is_visible, draft_content, published_content,
         draft_version, published_version, draft_updated_by, updated_at
       ) VALUES($1,$2,$3,$4,$5,$5,1,1,$6,datetime('now'))
       ON CONFLICT(slug) DO UPDATE SET
         title = excluded.title,
         display_order = excluded.display_order,
         is_visible = excluded.is_visible,
         draft_content = excluded.draft_content,
         published_content = excluded.published_content,
         draft_version = site_collections.draft_version + 1,
         published_version = site_collections.draft_version + 1,
         draft_updated_by = excluded.draft_updated_by,
         updated_at = excluded.updated_at`,
      [content.slug, content.title, displayOrder, isVisible, stringify(content), userId]
    );
  }

  for (const [factKey, value] of Object.entries(snapshot.businessFacts)) {
    await execute(
      `UPDATE site_business_facts
       SET draft_value = $2, published_value = $2, draft_version = draft_version + 1,
           published_version = draft_version + 1, draft_updated_by = $3, updated_at = datetime('now')
       WHERE fact_key = $1`,
      [factKey, stringify(value), userId]
    );
  }

  await execute('UPDATE site_stores SET is_visible = false');
  for (const [index, content] of snapshot.stores.entries()) {
    const displayOrder = content.displayOrder ?? index;
    const isVisible = content.isVisible ?? true;
    await execute(
      `INSERT INTO site_stores(
         store_key, display_order, is_visible, draft_content, published_content,
         draft_version, published_version, draft_updated_by, updated_at
       ) VALUES($1,$2,$3,$4,$4,1,1,$5,datetime('now'))
       ON CONFLICT(store_key) DO UPDATE SET
         display_order = excluded.display_order,
         is_visible = excluded.is_visible,
         draft_content = excluded.draft_content,
         published_content = excluded.published_content,
         draft_version = site_stores.draft_version + 1,
         published_version = site_stores.draft_version + 1,
         draft_updated_by = excluded.draft_updated_by,
         updated_at = excluded.updated_at`,
      [content.key, displayOrder, isVisible, stringify(content), userId]
    );
  }
}

async function buildSnapshot(
  execute: QueryExecutor,
  source: 'draft' | 'published',
  version: number,
  publishedAt: string
): Promise<PublicSiteSnapshot> {
  const contentColumn = source === 'draft' ? 'draft_content' : 'published_content';
  const factColumn = source === 'draft' ? 'draft_value' : 'published_value';
  const [pages, collections, facts, stores, media] = await Promise.all([
    execute<PageRow>(`SELECT * FROM site_pages ORDER BY slug`),
    execute<CollectionRow>(`SELECT * FROM site_collections ORDER BY display_order, title`),
    execute<FactRow>(`SELECT * FROM site_business_facts ORDER BY category, fact_key`),
    execute<StoreRow>(`SELECT * FROM site_stores ORDER BY display_order, store_key`),
    execute<MediaRow>('SELECT * FROM site_media_assets WHERE is_active = true ORDER BY created_at DESC')
  ]);

  const pageRecord: Record<string, SitePageContent> = {};
  for (const row of pages.rows) {
    const content = parseJson<SitePageContent | null>(row[contentColumn], null);
    if (content) pageRecord[row.slug] = content;
  }

  const collectionContent = collections.rows.map((row) => ({
    ...parseJson<SiteCollectionContent>(row[contentColumn], fallbackCollection(row.slug, row.title)),
    displayOrder: Number(row.display_order),
    isVisible: Boolean(row.is_visible)
  }));

  const factRecord: Record<string, SiteBusinessFactValue> = {};
  for (const row of facts.rows) {
    if (!Boolean(row.is_public)) continue;
    factRecord[row.fact_key] = parseJson<SiteBusinessFactValue>(row[factColumn], {});
  }

  const storeContent = stores.rows.map((row) => ({
    ...parseJson<SiteStoreContent>(row[contentColumn], fallbackStore(row.store_key)),
    displayOrder: Number(row.display_order),
    isVisible: Boolean(row.is_visible)
  }));

  const referencedAssetIds = collectAssetIds({
    pages: pageRecord,
    collections: collectionContent,
    businessFacts: factRecord,
    stores: storeContent
  });
  let foundPosterDependency = true;
  while (foundPosterDependency) {
    foundPosterDependency = false;
    for (const row of media.rows) {
      if (!referencedAssetIds.has(row.id) || !row.poster_asset_id || referencedAssetIds.has(row.poster_asset_id)) continue;
      referencedAssetIds.add(row.poster_asset_id);
      foundPosterDependency = true;
    }
  }
  const mediaRecord: Record<string, PublicSiteMediaAsset> = {};
  for (const row of media.rows) {
    if (referencedAssetIds.has(row.id)) mediaRecord[row.id] = toPublicMedia(row);
  }

  return {
    schemaVersion: 1,
    version,
    publishedAt,
    pages: pageRecord,
    collections: collectionContent,
    businessFacts: factRecord,
    stores: storeContent,
    media: mediaRecord
  };
}

export async function validateSiteSnapshot(
  snapshot: PublicSiteSnapshot,
  execute: QueryExecutor = query
): Promise<SiteValidationReport> {
  const issues: SiteValidationIssue[] = [];
  const requiredPages = ['home', 'collections', 'about', 'services', 'gold-scheme', 'stores', 'contact'];
  for (const slug of requiredPages) {
    if (!snapshot.pages[slug]) addIssue(issues, 'error', 'page', slug, 'page', 'Required website page is missing.');
  }
  for (const [slug, pageContent] of Object.entries(snapshot.pages)) {
    const parsed = sitePageContentSchema.safeParse(pageContent);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        addIssue(issues, 'error', 'page', slug, issue.path.join('.'), issue.message);
      }
    }
  }

  const collectionSlugs = new Set<string>();
  for (const content of snapshot.collections) {
    const parsed = siteCollectionContentSchema.safeParse(content);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        addIssue(issues, 'error', 'collection', content.slug || 'unknown', issue.path.join('.'), issue.message);
      }
    }
    if (collectionSlugs.has(content.slug)) {
      addIssue(issues, 'error', 'collection', content.slug, 'slug', 'Collection slug must be unique.');
    }
    collectionSlugs.add(content.slug);
    if (content.isVisible !== false && content.gallery.length === 0) {
      addIssue(issues, 'warning', 'collection', content.slug, 'gallery', 'Visible collection has no gallery items.');
    }
  }

  const visibleStores = snapshot.stores.filter((store) => store.isVisible !== false);
  if (!visibleStores.length) addIssue(issues, 'error', 'system', 'stores', 'stores', 'At least one visible showroom is required.');
  const storeKeys = new Set<string>();
  const pincodes = new Set<string>();
  for (const store of snapshot.stores) {
    const parsed = siteStoreContentSchema.safeParse(store);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        addIssue(issues, 'error', 'store', store.key || 'unknown', issue.path.join('.'), issue.message);
      }
    }
    if (storeKeys.has(store.key)) addIssue(issues, 'error', 'store', store.key, 'key', 'Store key must be unique.');
    storeKeys.add(store.key);
    if (store.isVisible !== false && !store.pincode) {
      addIssue(issues, 'error', 'store', store.key, 'pincode', 'A visible showroom requires a unique 6-digit pincode for bot routing.');
    }
    if (store.isVisible !== false && store.pincode) {
      if (pincodes.has(store.pincode)) {
        addIssue(issues, 'error', 'store', store.key, 'pincode', 'Visible showrooms must not share a pincode; nearest-showroom routing would be ambiguous.');
      }
      pincodes.add(store.pincode);
    }
  }

  validateProtectedBusinessFacts(snapshot.businessFacts, issues);
  await validateBotSharedBusinessFactFlags(execute, issues);
  validatePublicWording(snapshot, issues);

  const referencedAssetIds = collectAssetIds(snapshot);
  if (referencedAssetIds.size) {
    const placeholders = [...referencedAssetIds].map((_, index) => `$${index + 1}`).join(', ');
    const assets = await execute<{ id: string; is_active: number; alt_text: string; media_type: string; poster_asset_id: string | null }>(
      `SELECT id, is_active, alt_text, media_type, poster_asset_id FROM site_media_assets WHERE id IN (${placeholders})`,
      [...referencedAssetIds]
    );
    const byId = new Map(assets.rows.map((row) => [row.id, row]));
    for (const assetId of referencedAssetIds) {
      const asset = byId.get(assetId);
      if (!asset || !Boolean(asset.is_active)) {
        addIssue(issues, 'error', 'media', assetId, 'assetId', 'Referenced media is missing or inactive.');
      } else if (asset.media_type === 'image' && !asset.alt_text.trim()) {
        addIssue(issues, 'error', 'media', assetId, 'altText', 'Published images require alt text.');
      } else if (asset.media_type === 'video' && !asset.poster_asset_id) {
        addIssue(issues, 'error', 'media', assetId, 'posterAssetId', 'Published videos require an image poster.');
      } else {
        try {
          await getSiteMediaFile(assetId, 'primary', false);
        } catch {
          addIssue(issues, 'error', 'media', assetId, 'file', 'Referenced media file is missing or unreadable.');
        }
      }
    }
  }

  const errors = issues.filter((issue) => issue.level === 'error').length;
  const warnings = issues.length - errors;
  return { valid: errors === 0, errors, warnings, issues, checkedAt: new Date().toISOString() };
}

async function validateBotSharedBusinessFactFlags(
  execute: QueryExecutor,
  issues: SiteValidationIssue[]
) {
  const protectedKeys = [
    'contact.whatsapp',
    'offer.zero_making',
    'offer.diamond_value',
    'tax.jewellery_gst',
    'policy.online_ordering'
  ];
  const placeholders = protectedKeys.map((_, index) => `$${index + 1}`).join(', ');
  const result = await execute<{ fact_key: string; is_public: number; shared_with_bot: number }>(
    `SELECT fact_key, is_public, shared_with_bot
     FROM site_business_facts
     WHERE fact_key IN (${placeholders})`,
    protectedKeys
  );
  const rows = new Map(result.rows.map((row) => [row.fact_key, row]));
  for (const key of protectedKeys) {
    const row = rows.get(key);
    if (!row || !Boolean(row.is_public)) {
      addIssue(issues, 'error', 'business_fact', key, 'isPublic', 'Protected public facts cannot be hidden from the website.');
    }
    if (!row || !Boolean(row.shared_with_bot)) {
      addIssue(issues, 'error', 'business_fact', key, 'sharedWithBot', 'Protected public facts must stay shared with Sunaar Bot.');
    }
  }
}

function validateProtectedBusinessFacts(
  facts: Record<string, SiteBusinessFactValue>,
  issues: SiteValidationIssue[]
) {
  const gst = facts['tax.jewellery_gst'];
  if (gst?.amount !== 3) {
    addIssue(issues, 'error', 'business_fact', 'tax.jewellery_gst', 'amount', 'Verified jewellery GST must remain 3%.');
  }
  const making = facts['offer.zero_making'];
  if (making?.enabled !== true || making.amount !== 0) {
    addIssue(issues, 'error', 'business_fact', 'offer.zero_making', 'amount', 'Published zero-making offer must remain enabled at 0%.');
  }
  const diamond = facts['offer.diamond_value'];
  if (diamond?.enabled !== true || diamond.amount !== 50) {
    addIssue(issues, 'error', 'business_fact', 'offer.diamond_value', 'amount', 'Published diamond-value offer must remain 50%.');
  }
  const onlineOrder = facts['policy.online_ordering'];
  if (onlineOrder?.enabled !== false) {
    addIssue(issues, 'error', 'business_fact', 'policy.online_ordering', 'enabled', 'Online jewellery ordering must remain disabled.');
  }
  const whatsapp = facts['contact.whatsapp'];
  if (!/70289\s*70289/.test(String(whatsapp?.phone ?? '').replace(/-/g, ''))) {
    addIssue(issues, 'error', 'business_fact', 'contact.whatsapp', 'phone', 'Verified WhatsApp number must be +91 7028970289.');
  }
}

function validatePublicWording(snapshot: PublicSiteSnapshot, issues: SiteValidationIssue[]) {
  const publicText = stringify({ pages: snapshot.pages, collections: snapshot.collections, businessFacts: snapshot.businessFacts });
  if (/\bkitty\b/i.test(publicText)) {
    addIssue(issues, 'error', 'system', 'public_copy', 'wording', 'Use savings scheme instead of kitty in public content.');
  }
  if (/lucky\s*draw/i.test(publicText)) {
    addIssue(issues, 'error', 'system', 'public_copy', 'wording', 'Lucky draw must not appear in public content.');
  }
  if (/undefined|NaN|\{\{|%s|\uFFFD/.test(publicText)) {
    addIssue(issues, 'error', 'system', 'public_copy', 'format', 'Public content contains an unresolved or corrupted token.');
  }
}

function collectAssetIds(value: unknown, result = new Set<string>()): Set<string> {
  if (!value || typeof value !== 'object') return result;
  if (Array.isArray(value)) {
    for (const item of value) collectAssetIds(item, result);
    return result;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key === 'assetId' && typeof nested === 'string' && nested) result.add(nested);
    else collectAssetIds(nested, result);
  }
  return result;
}

function summarizeChanges(previous: PublicSiteSnapshot | null, next: PublicSiteSnapshot) {
  if (!previous) return { initial: true, pages: Object.keys(next.pages), collections: next.collections.map((item) => item.slug) };
  return {
    pages: changedRecordKeys(previous.pages, next.pages),
    collections: changedArrayKeys(previous.collections, next.collections, (item) => item.slug),
    businessFacts: changedRecordKeys(previous.businessFacts, next.businessFacts),
    stores: changedArrayKeys(previous.stores, next.stores, (item) => item.key),
    media: changedRecordKeys(previous.media, next.media)
  };
}

function changedRecordKeys(previous: Record<string, unknown>, next: Record<string, unknown>) {
  return [...new Set([...Object.keys(previous), ...Object.keys(next)])].filter(
    (key) => stringify(previous[key]) !== stringify(next[key])
  );
}

function changedArrayKeys<T>(previous: T[], next: T[], key: (item: T) => string) {
  const previousByKey = new Map(previous.map((item) => [key(item), item]));
  const nextByKey = new Map(next.map((item) => [key(item), item]));
  return [...new Set([...previousByKey.keys(), ...nextByKey.keys()])].filter(
    (itemKey) => stringify(previousByKey.get(itemKey)) !== stringify(nextByKey.get(itemKey))
  );
}

function toAdminPage(row: PageRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    draft: parseJson<SitePageContent | null>(row.draft_content, null),
    published: parseJson<SitePageContent | null>(row.published_content, null),
    draftVersion: Number(row.draft_version),
    publishedVersion: Number(row.published_version),
    changed: row.draft_content !== row.published_content,
    updatedAt: row.updated_at
  };
}

function toAdminCollection(row: CollectionRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    displayOrder: Number(row.display_order),
    isVisible: Boolean(row.is_visible),
    draft: parseJson<SiteCollectionContent | null>(row.draft_content, null),
    published: parseJson<SiteCollectionContent | null>(row.published_content, null),
    draftVersion: Number(row.draft_version),
    publishedVersion: Number(row.published_version),
    changed: row.draft_content !== row.published_content || Number(row.draft_version) !== Number(row.published_version),
    updatedAt: row.updated_at
  };
}

function toAdminFact(row: FactRow) {
  return {
    id: row.id,
    key: row.fact_key,
    category: row.category,
    label: row.label,
    isPublic: Boolean(row.is_public),
    sharedWithBot: Boolean(row.shared_with_bot),
    draft: parseJson<SiteBusinessFactValue>(row.draft_value, {}),
    published: parseJson<SiteBusinessFactValue>(row.published_value, {}),
    draftVersion: Number(row.draft_version),
    publishedVersion: Number(row.published_version),
    changed: row.draft_value !== row.published_value || Number(row.draft_version) !== Number(row.published_version),
    updatedAt: row.updated_at
  };
}

function toAdminStore(row: StoreRow) {
  return {
    id: row.id,
    key: row.store_key,
    displayOrder: Number(row.display_order),
    isVisible: Boolean(row.is_visible),
    draft: parseJson<SiteStoreContent | null>(row.draft_content, null),
    published: parseJson<SiteStoreContent | null>(row.published_content, null),
    draftVersion: Number(row.draft_version),
    publishedVersion: Number(row.published_version),
    changed: row.draft_content !== row.published_content || Number(row.draft_version) !== Number(row.published_version),
    updatedAt: row.updated_at
  };
}

function toAdminMedia(row: MediaRow) {
  return {
    ...toPublicMedia(row),
    originalName: row.original_name,
    byteSize: Number(row.byte_size),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function toPublicMedia(row: MediaRow): PublicSiteMediaAsset {
  const variants = parseJson<Record<string, string>>(row.variants, {});
  const primaryVariant = row.media_type === 'image' ? variants.webp ?? variants.original : variants.original;
  return {
    id: row.id,
    mediaType: row.media_type,
    mimeType: row.mime_type,
    width: row.width === null ? null : Number(row.width),
    height: row.height === null ? null : Number(row.height),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    altText: row.alt_text,
    focalX: Number(row.focal_x),
    focalY: Number(row.focal_y),
    focalMobileX: Number(row.focal_mobile_x),
    focalMobileY: Number(row.focal_mobile_y),
    url: `/api/public/site-media/${row.id}/${primaryVariant ? 'primary' : 'original'}`,
    thumbnailUrl: variants.thumbnail ? `/api/public/site-media/${row.id}/thumbnail` : null,
    posterUrl: row.poster_asset_id ? `/api/public/site-media/${row.poster_asset_id}/primary` : null
  };
}

function toInternalPreviewSnapshot(snapshot: PublicSiteSnapshot): PublicSiteSnapshot {
  const publicPrefix = '/api/public/site-media/';
  const internalPrefix = '/api/internal/website-admin/media/';
  return {
    ...snapshot,
    media: Object.fromEntries(
      Object.entries(snapshot.media).map(([id, asset]) => [
        id,
        {
          ...asset,
          url: `${internalPrefix}${id}/primary`,
          thumbnailUrl: asset.thumbnailUrl ? `${internalPrefix}${id}/thumbnail` : null,
          posterUrl: asset.posterUrl?.replace(publicPrefix, internalPrefix) ?? null
        }
      ])
    )
  };
}

type PublicationListRow = {
  id: string;
  version_number: number;
  publication_kind: 'seed' | 'publish' | 'rollback';
  published_at: string;
  published_by: string | null;
  publisher_name: string | null;
  publisher_email: string | null;
  change_summary: string;
  validation_report: string;
  source_publication_id: string | null;
};

type WebsiteAuditRow = {
  id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: string;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
};

const publicationListSql = `
  SELECT publication.id, publication.version_number, publication.publication_kind,
         publication.published_at, publication.published_by, publication.change_summary,
         publication.validation_report, publication.source_publication_id,
         user.full_name AS publisher_name, user.email AS publisher_email
  FROM site_publications publication
  LEFT JOIN users user ON user.id = publication.published_by
  ORDER BY publication.version_number DESC
  LIMIT 100`;

const websiteAuditListSql = `
  SELECT audit.id, audit.action, audit.resource_type, audit.resource_id, audit.metadata,
         audit.created_at, user.full_name AS actor_name, user.email AS actor_email
  FROM audit_logs audit
  LEFT JOIN users user ON user.id = audit.actor_user_id
  WHERE audit.action LIKE 'website.%'
  ORDER BY audit.created_at DESC, audit.id DESC
  LIMIT 100`;

function toPublicationListItem(row: PublicationListRow) {
  return {
    id: row.id,
    version: Number(row.version_number),
    kind: row.publication_kind,
    publishedAt: row.published_at,
    publisher: row.publisher_name ? { name: row.publisher_name, email: row.publisher_email } : null,
    changeSummary: parseJson<Record<string, unknown>>(row.change_summary, {}),
    validation: parseJson<SiteValidationReport>(row.validation_report, {
      valid: false,
      errors: 1,
      warnings: 0,
      issues: [],
      checkedAt: row.published_at
    }),
    sourcePublicationId: row.source_publication_id
  };
}

function toWebsiteAuditItem(row: WebsiteAuditRow) {
  return {
    id: row.id,
    action: row.action,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    metadata: parseJson<Record<string, unknown>>(row.metadata, {}),
    createdAt: row.created_at,
    actor: row.actor_name ? { name: row.actor_name, email: row.actor_email } : null
  };
}

async function insertAudit(
  execute: QueryExecutor,
  actorUserId: string,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: Record<string, unknown>
) {
  await execute(
    `INSERT INTO audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
     VALUES($1,$2,$3,$4,$5)`,
    [actorUserId, action, resourceType, resourceId, stringify(metadata)]
  );
}

function fallbackCollection(slug: string, title: string): SiteCollectionContent {
  return {
    slug,
    title,
    eyebrow: 'Collection',
    shortDescription: 'Current collection details are being prepared.',
    story: 'Please contact a Sunaar showroom for current collection details.',
    enquiryText: `${title} collection ke details chahiye`,
    heroMode: 'wide',
    hero: { src: '/site/images/editorial-hero.webp', alt: `${title} by Sunaar`, focalX: 0.5, focalY: 0.5 },
    gallery: []
  };
}

function fallbackStore(key: string): SiteStoreContent {
  return {
    key,
    name: 'Sunaar showroom',
    city: 'India',
    address: 'Contact Sunaar for the verified address.',
    phone: '+91 7028970289',
    timing: 'Please call to confirm timing.'
  };
}

function addIssue(
  issues: SiteValidationIssue[],
  level: SiteValidationIssue['level'],
  resourceType: SiteValidationIssue['resourceType'],
  resourceKey: string,
  field: string,
  message: string
) {
  issues.push({ level, resourceType, resourceKey, field, message });
}

function stringify(value: unknown) {
  return JSON.stringify(value);
}

type AuditValueChange = {
  path: string;
  before: unknown;
  after: unknown;
};

function auditValueChanges(before: unknown, after: unknown) {
  const changes: AuditValueChange[] = [];
  collectAuditValueChanges(before, after, '', changes);
  return changes;
}

function collectAuditValueChanges(
  before: unknown,
  after: unknown,
  path: string,
  changes: AuditValueChange[]
) {
  if (stringify(before) === stringify(after)) return;
  if (isPlainRecord(before) || isPlainRecord(after)) {
    const beforeRecord = isPlainRecord(before) ? before : {};
    const afterRecord = isPlainRecord(after) ? after : {};
    const keys = new Set([...Object.keys(beforeRecord), ...Object.keys(afterRecord)]);
    for (const key of keys) {
      collectAuditValueChanges(
        beforeRecord[key],
        afterRecord[key],
        path ? `${path}.${key}` : key,
        changes
      );
    }
    return;
  }
  changes.push({
    path: path || '$',
    before: before === undefined ? null : before,
    after: after === undefined ? null : after
  });
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hashJson(value: unknown) {
  return createHash('sha256').update(stringify(value)).digest('hex');
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return (value as T) ?? fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
