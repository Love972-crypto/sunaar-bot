import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';

const configMock = vi.hoisted(() => ({
  DATABASE_PROVIDER: 'sqlite',
  SQLITE_DB_PATH: '',
  SITE_MEDIA_DIR: '',
  MAX_UPLOAD_MB: 5
}));
vi.mock('../config.js', () => ({ config: configMock }));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;
let content: typeof import('../services/siteContentService.js') | null = null;
let media: typeof import('../services/siteMediaService.js') | null = null;

const manager: AuthUser = {
  id: 'site-manager-1',
  email: 'manager@example.com',
  fullName: 'Site Manager',
  role: 'manager',
  accessRank: 2
};

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWP4f53hPwgzwBgAZ7QLVeblol4AAAAASUVORK5CYII=',
  'base64'
);

describe('website media library', () => {
  beforeEach(async () => {
    vi.resetModules();
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-site-media-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'site-media.sqlite');
    configMock.SITE_MEDIA_DIR = path.join(temporaryRoot, 'media');
    db = await import('../db.js');
    const migrations = await import('../services/migrationService.js');
    await migrations.runMigrations();
    await db.query(
      `INSERT INTO users(id, email, password_hash, full_name, role_id)
       SELECT $1,$2,'test-hash',$3,id FROM roles WHERE name = 'manager'`,
      [manager.id, manager.email, manager.fullName]
    );
    content = await import('../services/siteContentService.js');
    media = await import('../services/siteMediaService.js');
    await content.ensureSiteContentSeed();
  });

  afterEach(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    content = null;
    media = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('validates file signatures, creates no-upscale WebP variants, deduplicates, and hides unused drafts publicly', async () => {
    const uploaded = await media!.saveSiteMediaUpload({
      file: uploadFile('hero.png', 'application/x-msdownload', png),
      altText: 'A verified Sunaar jewellery image',
      focalX: 0.4,
      focalY: 0.6,
      user: manager
    });
    expect(uploaded.duplicate).toBe(false);
    expect(uploaded.asset).toMatchObject({ mediaType: 'image', width: 2, height: 2, focalX: 0.4, focalY: 0.6 });
    expect(fs.existsSync(path.join(configMock.SITE_MEDIA_DIR, uploaded.asset.id, 'optimized.webp'))).toBe(true);
    expect(fs.existsSync(path.join(configMock.SITE_MEDIA_DIR, uploaded.asset.id, 'thumbnail.webp'))).toBe(true);
    expect((await content!.getPublishedSiteSnapshot())?.media[uploaded.asset.id]).toBeUndefined();
    await expect(media!.getSiteMediaFile(uploaded.asset.id, 'primary', true)).rejects.toMatchObject({
      code: 'SITE_MEDIA_NOT_FOUND'
    });
    await expect(media!.getSiteMediaFile(uploaded.asset.id, 'primary', false)).resolves.toMatchObject({
      mimeType: 'image/webp',
      immutable: false
    });

    const duplicate = await media!.saveSiteMediaUpload({
      file: uploadFile('same-image.png', 'image/png', png),
      altText: 'Duplicate upload',
      focalX: 0.5,
      focalY: 0.5,
      user: manager
    });
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.asset.id).toBe(uploaded.asset.id);
  });

  it('blocks unsupported bytes, blank image alt text, and deactivation while a draft references the asset', async () => {
    await expect(
      media!.saveSiteMediaUpload({
        file: uploadFile('payload.png', 'image/png', Buffer.from('not an image')),
        altText: 'Unsafe payload',
        focalX: 0.5,
        focalY: 0.5,
        user: manager
      })
    ).rejects.toMatchObject({ code: 'SITE_MEDIA_TYPE_UNSUPPORTED' });

    await expect(
      media!.saveSiteMediaUpload({
        file: uploadFile('disguised-video.mp4', 'video/mp4', Buffer.from('MZ00ftypisom0000mdatmalicious-payload')),
        altText: 'Disguised executable payload',
        focalX: 0.5,
        focalY: 0.5,
        user: manager
      })
    ).rejects.toMatchObject({ code: 'SITE_MEDIA_TYPE_UNSUPPORTED' });

    await expect(
      media!.saveSiteMediaUpload({
        file: uploadFile('blank-alt.png', 'image/png', png),
        altText: '',
        focalX: 0.5,
        focalY: 0.5,
        user: manager
      })
    ).rejects.toMatchObject({ code: 'SITE_MEDIA_ALT_REQUIRED' });

    const uploaded = await media!.saveSiteMediaUpload({
      file: uploadFile('referenced.png', 'image/png', png),
      altText: 'Referenced Sunaar hero',
      focalX: 0.5,
      focalY: 0.5,
      user: manager
    });
    const bootstrap = await content!.getWebsiteAdminBootstrap(manager);
    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    await content!.updateSitePageDraft(
      'home',
      {
        ...home.draft!,
        sections: {
          ...home.draft!.sections,
          uploadedHero: { assetId: uploaded.asset.id, alt: 'Referenced Sunaar hero', focalX: 0.5, focalY: 0.5 }
        }
      },
      manager.id
    );

    const privatePreview = await content!.getDraftSitePreview();
    expect(privatePreview.snapshot.media[uploaded.asset.id]?.url).toBe(
      `/api/internal/website-admin/media/${uploaded.asset.id}/primary`
    );
    expect((await content!.getPublishedSiteSnapshot())?.media[uploaded.asset.id]).toBeUndefined();

    const published = await content!.publishSiteDraft({ ...manager, role: 'owner', accessRank: 3 });
    expect(published.published).toBe(true);
    expect((await content!.getPublishedSiteSnapshot())?.media[uploaded.asset.id]?.url).toBe(
      `/api/public/site-media/${uploaded.asset.id}/primary`
    );

    await expect(media!.deactivateSiteMedia(uploaded.asset.id, manager)).rejects.toMatchObject({ code: 'SITE_MEDIA_IN_USE' });
  });

  it('blocks publication when a referenced media file is missing from persistent storage', async () => {
    const uploaded = await media!.saveSiteMediaUpload({
      file: uploadFile('missing-after-upload.png', 'image/png', png),
      altText: 'A media integrity fixture',
      focalX: 0.5,
      focalY: 0.5,
      user: manager
    });
    const bootstrap = await content!.getWebsiteAdminBootstrap(manager);
    const home = bootstrap.pages.find((page) => page.slug === 'home')!;
    await content!.updateSitePageDraft('home', {
      ...home.draft!,
      sections: {
        ...home.draft!.sections,
        mediaIntegrityFixture: {
          assetId: uploaded.asset.id,
          alt: 'A media integrity fixture',
          focalX: 0.5,
          focalY: 0.5
        }
      }
    }, manager.id);
    fs.rmSync(path.join(configMock.SITE_MEDIA_DIR, uploaded.asset.id, 'optimized.webp'));

    const validation = await content!.validateSiteDraft();
    expect(validation.valid).toBe(false);
    expect(validation.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ resourceKey: uploaded.asset.id, field: 'file', level: 'error' })
    ]));
  });
});

function uploadFile(originalname: string, mimetype: string, buffer: Buffer): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname,
    encoding: '7bit',
    mimetype,
    size: buffer.length,
    destination: '',
    filename: originalname,
    path: '',
    buffer,
    stream: undefined as never
  };
}
