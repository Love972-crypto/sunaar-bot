import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';

const configMock = vi.hoisted(() => ({
  DATABASE_PROVIDER: 'sqlite',
  SQLITE_DB_PATH: '',
  SITE_MEDIA_DIR: '',
  MAX_UPLOAD_MB: 5,
  NODE_ENV: 'test',
  JWT_SECRET: 'website-admin-route-test-secret-with-enough-characters'
}));

vi.mock('../config.js', () => ({ config: configMock }));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;
let content: typeof import('../services/siteContentService.js') | null = null;
let websiteAdminRouter: typeof import('../routes/websiteAdminRoutes.js').default | null = null;
let routeErrorHandler: typeof import('../utils/errors.js').errorHandler | null = null;

const users = {
  staff: { id: 'site-staff-route', email: 'staff@example.com', fullName: 'Site Staff', role: 'sales_staff', accessRank: 1 },
  manager: { id: 'site-manager-route', email: 'manager@example.com', fullName: 'Site Manager', role: 'manager', accessRank: 2 },
  owner: { id: 'site-owner-route', email: 'owner@example.com', fullName: 'Site Owner', role: 'owner', accessRank: 3 }
} satisfies Record<string, AuthUser>;

let currentUser: AuthUser = users.owner;

describe('website admin HTTP permissions and release lifecycle', () => {
  beforeEach(async () => {
    vi.resetModules();
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-website-admin-routes-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'website-admin.sqlite');
    configMock.SITE_MEDIA_DIR = path.join(temporaryRoot, 'site-media');
    currentUser = users.owner;
    db = await import('../db.js');
    const migrations = await import('../services/migrationService.js');
    await migrations.runMigrations();
    for (const user of Object.values(users)) {
      await db.query(
        `INSERT INTO users(id, email, password_hash, full_name, role_id)
         SELECT $1,$2,'test-hash',$3,id FROM roles WHERE name = $4`,
        [user.id, user.email, user.fullName, user.role]
      );
    }
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();
    websiteAdminRouter = (await import('../routes/websiteAdminRoutes.js')).default;
    routeErrorHandler = (await import('../utils/errors.js')).errorHandler;
  });

  afterEach(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    content = null;
    websiteAdminRouter = null;
    routeErrorHandler = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('keeps staff read-only, lets managers prepare private drafts, and reserves publish for owners', async () => {
    const app = testApp();

    currentUser = users.staff;
    const staffBootstrap = await request(app).get('/api/internal/website-admin');
    expect(staffBootstrap.status).toBe(200);
    expect(staffBootstrap.body.capabilities).toMatchObject({
      canRead: true,
      canEditDrafts: false,
      canUploadMedia: false,
      canPublish: false,
      canRollback: false
    });
    const home = staffBootstrap.body.pages.find((page: { slug: string }) => page.slug === 'home');
    const blockedEdit = await request(app)
      .put('/api/internal/website-admin/pages/home')
      .send({ ...home.draft, title: 'Blocked staff edit' });
    expect(blockedEdit.status).toBe(403);

    currentUser = users.manager;
    const managerEdit = await request(app)
      .put('/api/internal/website-admin/pages/home')
      .send({ ...home.draft, title: 'Private manager draft' });
    expect(managerEdit.status).toBe(200);
    expect(managerEdit.body.changed).toBe(true);
    expect((await content!.getPublishedSiteSnapshot())?.pages.home.title).toBe('Sunaar The Jeweller');
    expect((await content!.getDraftSitePreview()).snapshot.pages.home.title).toBe('Private manager draft');
    expect((await request(app).post('/api/internal/website-admin/validate')).status).toBe(200);
    expect((await request(app).post('/api/internal/website-admin/publish')).status).toBe(403);

    currentUser = users.owner;
    const published = await request(app).post('/api/internal/website-admin/publish');
    expect(published.status).toBe(201);
    expect(published.body).toMatchObject({ published: true, version: 2 });
    expect((await content!.getPublishedSiteSnapshot())?.pages.home.title).toBe('Private manager draft');

    const audit = await db!.query<{ action: string; actor_user_id: string; metadata: string }>(
      `SELECT action, actor_user_id, metadata FROM audit_logs
       WHERE action IN ('website.page_draft.updated','website.published')
       ORDER BY created_at, action`
    );
    expect(audit.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'website.page_draft.updated', actor_user_id: users.manager.id }),
        expect.objectContaining({ action: 'website.published', actor_user_id: users.owner.id })
      ])
    );
    const pageAudit = audit.rows.find((row) => row.action === 'website.page_draft.updated');
    expect(JSON.parse(pageAudit!.metadata).changes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: 'title',
        before: 'Sunaar The Jeweller',
        after: 'Private manager draft'
      })
    ]));
  });

  it('uploads separate PC and phone collection media through HTTP and publishes one shared product description', async () => {
    const app = testApp();
    currentUser = users.manager;

    const [desktopPng, phonePng] = await Promise.all([
      sharp({
        create: { width: 8, height: 5, channels: 4, background: { r: 132, g: 29, b: 54, alpha: 1 } }
      }).png().toBuffer(),
      sharp({
        create: { width: 5, height: 8, channels: 4, background: { r: 18, g: 74, b: 61, alpha: 1 } }
      }).png().toBuffer()
    ]);
    const desktopUpload = await request(app)
      .post('/api/internal/website-admin/media')
      .field('altText', 'Sunaar desktop collection fixture')
      .field('focalX', '0.44')
      .field('focalY', '0.36')
      .attach('file', desktopPng, { filename: 'collection-desktop.png', contentType: 'image/png' });
    const phoneUpload = await request(app)
      .post('/api/internal/website-admin/media')
      .field('altText', 'Sunaar phone collection fixture')
      .field('focalX', '0.51')
      .field('focalY', '0.28')
      .attach('file', phonePng, { filename: 'collection-phone.png', contentType: 'image/png' });

    expect(desktopUpload.status).toBe(201);
    expect(phoneUpload.status).toBe(201);
    expect(desktopUpload.body.asset.id).not.toBe(phoneUpload.body.asset.id);

    const bootstrap = await request(app).get('/api/internal/website-admin');
    const collection = bootstrap.body.collections.find(
      (item: { draft?: { gallery?: unknown[] } }) => item.draft?.gallery?.length
    );
    const sharedDescription = 'One owner-approved description shared across PC and phone layouts.';
    const nextContent = {
      ...collection.draft,
      hero: mediaReference(desktopUpload.body.asset, 'Sunaar desktop collection cover'),
      heroMobile: mediaReference(phoneUpload.body.asset, 'Sunaar phone collection cover'),
      gallery: collection.draft.gallery.map((piece: Record<string, unknown>, index: number) => index === 0 ? {
        ...piece,
        description: sharedDescription,
        isVisible: true,
        media: mediaReference(desktopUpload.body.asset, 'Sunaar desktop collection product'),
        mobileMedia: mediaReference(phoneUpload.body.asset, 'Sunaar phone collection product')
      } : piece)
    };
    const collectionPayload = {
      content: nextContent,
      displayOrder: collection.displayOrder,
      isVisible: true
    };

    currentUser = users.staff;
    await request(app)
      .put(`/api/internal/website-admin/collections/${collection.slug}`)
      .send(collectionPayload)
      .expect(403);

    currentUser = users.manager;
    const saved = await request(app)
      .put(`/api/internal/website-admin/collections/${collection.slug}`)
      .send(collectionPayload);
    expect(saved.status).toBe(200);
    expect(saved.body.changed).toBe(true);

    const preview = await request(app).get('/api/internal/website-admin/preview');
    const previewCollection = preview.body.snapshot.collections.find(
      (item: { slug: string }) => item.slug === collection.slug
    );
    expect(previewCollection.hero.assetId).toBe(desktopUpload.body.asset.id);
    expect(previewCollection.heroMobile.assetId).toBe(phoneUpload.body.asset.id);
    expect(previewCollection.gallery[0]).toMatchObject({
      description: sharedDescription,
      isVisible: true,
      media: { assetId: desktopUpload.body.asset.id },
      mobileMedia: { assetId: phoneUpload.body.asset.id }
    });
    expect((await content!.getPublishedSiteSnapshot())?.media[desktopUpload.body.asset.id]).toBeUndefined();
    expect((await content!.getPublishedSiteSnapshot())?.media[phoneUpload.body.asset.id]).toBeUndefined();

    currentUser = users.owner;
    await request(app).post('/api/internal/website-admin/publish').expect(201);
    const published = await content!.getPublishedSiteSnapshot();
    const publishedCollection = published!.collections.find((item) => item.slug === collection.slug)!;
    expect(publishedCollection.hero.assetId).toBe(desktopUpload.body.asset.id);
    expect(publishedCollection.heroMobile?.assetId).toBe(phoneUpload.body.asset.id);
    expect(publishedCollection.gallery[0]).toMatchObject({
      description: sharedDescription,
      media: { assetId: desktopUpload.body.asset.id },
      mobileMedia: { assetId: phoneUpload.body.asset.id }
    });
    expect(published!.media[desktopUpload.body.asset.id]?.url).toBe(
      `/api/public/site-media/${desktopUpload.body.asset.id}/primary`
    );
    expect(published!.media[phoneUpload.body.asset.id]?.url).toBe(
      `/api/public/site-media/${phoneUpload.body.asset.id}/primary`
    );
  });

  it('blocks manager rollback, allows owner rollback, and rejects disguised executable uploads', async () => {
    const app = testApp();
    const bootstrap = await request(app).get('/api/internal/website-admin');
    const seedPublication = bootstrap.body.publications.find((publication: { version: number }) => publication.version === 1);
    const home = bootstrap.body.pages.find((page: { slug: string }) => page.slug === 'home');

    currentUser = users.manager;
    await request(app)
      .put('/api/internal/website-admin/pages/home')
      .send({ ...home.draft, title: 'Rollback target change' })
      .expect(200);
    currentUser = users.owner;
    await request(app).post('/api/internal/website-admin/publish').expect(201);

    currentUser = users.manager;
    await request(app)
      .post(`/api/internal/website-admin/publications/${seedPublication.id}/rollback`)
      .expect(403);
    currentUser = users.owner;
    const rollback = await request(app)
      .post(`/api/internal/website-admin/publications/${seedPublication.id}/rollback`);
    expect(rollback.status).toBe(201);
    expect(rollback.body).toMatchObject({ rolledBack: true, version: 3 });
    expect((await content!.getPublishedSiteSnapshot())?.pages.home.title).toBe('Sunaar The Jeweller');

    currentUser = users.manager;
    const unsafeUpload = await request(app)
      .post('/api/internal/website-admin/media')
      .field('altText', 'Disguised executable')
      .attach('file', Buffer.from('MZ-not-an-image'), { filename: 'hero.png', contentType: 'image/png' });
    expect(unsafeUpload.status).toBe(415);
    expect(unsafeUpload.body).toMatchObject({ code: 'SITE_MEDIA_TYPE_UNSUPPORTED' });
  });

  it('never exposes the draft preview or draft media without an authenticated internal role', async () => {
    const app = testApp(false);
    await request(app).get('/api/internal/website-admin/preview').expect(403);
    await request(app).get('/api/internal/website-admin/media/not-public/primary').expect(403);
  });
});

function testApp(authenticated = true) {
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (authenticated) req.user = currentUser;
    next();
  });
  app.use('/api/internal/website-admin', websiteAdminRouter!);
  app.use(routeErrorHandler!);
  return app;
}

function mediaReference(
  asset: { id: string; width: number; height: number; focalX: number; focalY: number },
  alt: string
) {
  return {
    assetId: asset.id,
    alt,
    width: asset.width,
    height: asset.height,
    focalX: asset.focalX,
    focalY: asset.focalY
  };
}
