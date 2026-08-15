import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import type { AuthUser } from '../types.js';
import { AppError } from '../utils/errors.js';
import { resolveProjectPath } from '../utils/paths.js';

type SupportedMedia = {
  mediaType: 'image' | 'video';
  mimeType: string;
  extension: string;
};

type StoredMediaRow = {
  id: string;
  original_name: string;
  media_type: 'image' | 'video';
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  checksum_sha256: string;
  storage_path: string;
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

const mediaRoot = resolveProjectPath(config.SITE_MEDIA_DIR ?? 'data/site-media');

export async function saveSiteMediaUpload(input: {
  file: Express.Multer.File;
  altText: string;
  focalX: number;
  focalY: number;
  focalMobileX?: number;
  focalMobileY?: number;
  posterAssetId?: string | null;
  user: AuthUser;
}) {
  const detected = detectSupportedMedia(input.file.buffer);
  if (!detected) {
    throw new AppError(415, 'Only valid JPEG, PNG, WebP, MP4, or WebM media is accepted.', 'SITE_MEDIA_TYPE_UNSUPPORTED');
  }
  if (detected.mediaType === 'image' && !input.altText.trim()) {
    throw new AppError(400, 'Image alt text is required.', 'SITE_MEDIA_ALT_REQUIRED');
  }
  if (input.posterAssetId) await assertPosterAsset(input.posterAssetId);

  const checksum = createHash('sha256').update(input.file.buffer).digest('hex');
  const duplicate = await query<StoredMediaRow>(
    'SELECT * FROM site_media_assets WHERE checksum_sha256 = $1 AND is_active = true LIMIT 1',
    [checksum]
  );
  if (duplicate.rows[0]) return { asset: toAdminMedia(duplicate.rows[0]), duplicate: true };

  const id = randomUUID().replace(/-/g, '');
  const assetDir = path.join(mediaRoot, id);
  await fs.mkdir(assetDir, { recursive: true });

  let width: number | null = null;
  let height: number | null = null;
  const variants: Record<string, string> = {};
  try {
    const originalRelativePath = `${id}/original.${detected.extension}`;
    await fs.writeFile(path.join(mediaRoot, originalRelativePath), input.file.buffer, { flag: 'wx' });
    variants.original = originalRelativePath;

    if (detected.mediaType === 'image') {
      const image = sharp(input.file.buffer, { failOn: 'error' }).rotate();
      const metadata = await image.metadata();
      width = metadata.width ?? null;
      height = metadata.height ?? null;
      if (!width || !height || width > 12_000 || height > 12_000 || width * height > 80_000_000) {
        throw new AppError(400, 'Image dimensions are invalid or too large.', 'SITE_MEDIA_DIMENSIONS_INVALID');
      }
      const webpRelativePath = `${id}/optimized.webp`;
      const thumbnailRelativePath = `${id}/thumbnail.webp`;
      await sharp(input.file.buffer, { failOn: 'error' })
        .rotate()
        .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84, effort: 5 })
        .toFile(path.join(mediaRoot, webpRelativePath));
      await sharp(input.file.buffer, { failOn: 'error' })
        .rotate()
        .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 76, effort: 4 })
        .toFile(path.join(mediaRoot, thumbnailRelativePath));
      variants.webp = webpRelativePath;
      variants.thumbnail = thumbnailRelativePath;
    }

    const row = await withTransaction(async (client) => {
      const stored = await client.query<StoredMediaRow>(
        `INSERT INTO site_media_assets(
           id, original_name, media_type, mime_type, byte_size, width, height, checksum_sha256,
           storage_path, variants, alt_text, focal_x, focal_y, focal_mobile_x, focal_mobile_y, poster_asset_id, created_by
         ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         RETURNING *`,
        [
          id,
          sanitizeOriginalName(input.file.originalname),
          detected.mediaType,
          detected.mimeType,
          input.file.size,
          width,
          height,
          checksum,
          originalRelativePath,
          JSON.stringify(variants),
          input.altText.trim(),
          input.focalX,
          input.focalY,
          input.focalMobileX ?? input.focalX,
          input.focalMobileY ?? input.focalY,
          input.posterAssetId ?? null,
          input.user.id
        ]
      );
      const created = stored.rows[0];
      if (!created) throw new Error('Uploaded website media could not be saved.');
      await insertMediaAudit(client.query, input.user.id, 'website.media.uploaded', created.id, {
        before: null,
        after: {
          originalName: created.original_name,
          mediaType: created.media_type,
          byteSize: created.byte_size,
          checksum,
          altText: created.alt_text,
          focalX: created.focal_x,
          focalY: created.focal_y,
          focalMobileX: created.focal_mobile_x,
          focalMobileY: created.focal_mobile_y,
          posterAssetId: created.poster_asset_id,
          isActive: true
        }
      });
      return created;
    });
    return { asset: toAdminMedia(row), duplicate: false };
  } catch (error) {
    await fs.rm(assetDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

export async function updateSiteMediaMetadata(
  id: string,
  input: {
    altText: string;
    focalX: number;
    focalY: number;
    focalMobileX?: number;
    focalMobileY?: number;
    posterAssetId?: string | null;
  },
  user: AuthUser
) {
  if (input.posterAssetId) {
    if (input.posterAssetId === id) throw new AppError(400, 'A media asset cannot be its own poster.', 'SITE_MEDIA_POSTER_INVALID');
    await assertPosterAsset(input.posterAssetId);
  }
  return withTransaction(async (client) => {
    const current = await client.query<StoredMediaRow>('SELECT * FROM site_media_assets WHERE id = $1 AND is_active = true', [id]);
    if (!current.rows[0]) throw new AppError(404, 'Website media not found.', 'SITE_MEDIA_NOT_FOUND');
    if (current.rows[0].media_type === 'image' && !input.altText.trim()) {
      throw new AppError(400, 'Image alt text is required.', 'SITE_MEDIA_ALT_REQUIRED');
    }
    const updated = await client.query<StoredMediaRow>(
      `UPDATE site_media_assets
       SET alt_text = $2, focal_x = $3, focal_y = $4, focal_mobile_x = $5, focal_mobile_y = $6,
           poster_asset_id = $7, updated_at = datetime('now')
       WHERE id = $1 AND is_active = true
       RETURNING *`,
      [
        id,
        input.altText.trim(),
        input.focalX,
        input.focalY,
        input.focalMobileX ?? input.focalX,
        input.focalMobileY ?? input.focalY,
        input.posterAssetId ?? null
      ]
    );
    await insertMediaAudit(client.query, user.id, 'website.media.updated', id, {
      before: {
        altText: current.rows[0].alt_text,
        focalX: current.rows[0].focal_x,
        focalY: current.rows[0].focal_y,
        focalMobileX: current.rows[0].focal_mobile_x,
        focalMobileY: current.rows[0].focal_mobile_y,
        posterAssetId: current.rows[0].poster_asset_id
      },
      after: {
        altText: input.altText.trim(),
        focalX: input.focalX,
        focalY: input.focalY,
        focalMobileX: input.focalMobileX ?? input.focalX,
        focalMobileY: input.focalMobileY ?? input.focalY,
        posterAssetId: input.posterAssetId ?? null
      }
    });
    return toAdminMedia(updated.rows[0]);
  });
}

export async function deactivateSiteMedia(id: string, user: AuthUser) {
  return withTransaction(async (client) => {
    const usage = await findSiteMediaUsage(id);
    if (usage.length) {
      throw new AppError(
        409,
        `Media is still in use by ${usage.slice(0, 4).join(', ')}${usage.length > 4 ? ' and more' : ''}.`,
        'SITE_MEDIA_IN_USE'
      );
    }
    const result = await client.query<{ id: string }>(
      `UPDATE site_media_assets SET is_active = false, updated_at = datetime('now')
       WHERE id = $1 AND is_active = true
       RETURNING id`,
      [id]
    );
    if (!result.rows[0]) return false;
    await insertMediaAudit(client.query, user.id, 'website.media.deactivated', id, {
      before: { isActive: true },
      after: { isActive: false }
    });
    return true;
  });
}

export async function findSiteMediaUsage(id: string) {
  const token = `%"assetId":"${id}"%`;
  const usage: string[] = [];
  const [pages, collections, facts, stores, publications, posters] = await Promise.all([
    query<{ slug: string }>('SELECT slug FROM site_pages WHERE draft_content LIKE $1 OR published_content LIKE $1', [token]),
    query<{ slug: string }>('SELECT slug FROM site_collections WHERE draft_content LIKE $1 OR published_content LIKE $1', [token]),
    query<{ fact_key: string }>('SELECT fact_key FROM site_business_facts WHERE draft_value LIKE $1 OR published_value LIKE $1', [token]),
    query<{ store_key: string }>('SELECT store_key FROM site_stores WHERE draft_content LIKE $1 OR published_content LIKE $1', [token]),
    query<{ version_number: number }>('SELECT version_number FROM site_publications WHERE snapshot LIKE $1', [token]),
    query<{ id: string }>('SELECT id FROM site_media_assets WHERE poster_asset_id = $1 AND is_active = true', [id])
  ]);
  usage.push(...pages.rows.map((row) => `page:${row.slug}`));
  usage.push(...collections.rows.map((row) => `collection:${row.slug}`));
  usage.push(...facts.rows.map((row) => `fact:${row.fact_key}`));
  usage.push(...stores.rows.map((row) => `store:${row.store_key}`));
  usage.push(...publications.rows.map((row) => `publication:v${row.version_number}`));
  usage.push(...posters.rows.map((row) => `poster-for:${row.id}`));
  return usage;
}

export async function getSiteMediaFile(id: string, requestedVariant: string, publicOnly: boolean) {
  const result = await query<StoredMediaRow>('SELECT * FROM site_media_assets WHERE id = $1 AND is_active = true', [id]);
  const row = result.rows[0];
  if (!row) throw new AppError(404, 'Website media not found.', 'SITE_MEDIA_NOT_FOUND');
  if (publicOnly && !(await isMediaInActivePublication(id))) {
    throw new AppError(404, 'Website media not found.', 'SITE_MEDIA_NOT_FOUND');
  }
  const variants = parseVariants(row.variants);
  const variant = requestedVariant === 'primary'
    ? row.media_type === 'image' ? variants.webp ?? variants.original : variants.original
    : requestedVariant === 'thumbnail' ? variants.thumbnail
    : requestedVariant === 'original' ? variants.original
    : undefined;
  if (!variant) throw new AppError(404, 'Media variant not found.', 'SITE_MEDIA_VARIANT_NOT_FOUND');

  const absolutePath = path.resolve(mediaRoot, variant);
  const rootWithSeparator = `${path.resolve(mediaRoot)}${path.sep}`;
  if (!absolutePath.startsWith(rootWithSeparator)) {
    throw new AppError(400, 'Invalid media path.', 'SITE_MEDIA_PATH_INVALID');
  }
  await fs.access(absolutePath).catch(() => {
    throw new AppError(404, 'Media file is missing.', 'SITE_MEDIA_FILE_MISSING');
  });
  return {
    absolutePath,
    mimeType: variant.endsWith('.webp') ? 'image/webp' : row.mime_type,
    immutable: publicOnly
  };
}

async function isMediaInActivePublication(id: string) {
  const result = await query<{ snapshot: string }>(
    `SELECT publication.snapshot
     FROM site_publication_state state
     JOIN site_publications publication ON publication.id = state.active_publication_id
     WHERE state.singleton_id = 1`
  );
  if (!result.rows[0]) return false;
  try {
    const snapshot = JSON.parse(result.rows[0].snapshot) as { media?: Record<string, unknown> };
    return Boolean(snapshot.media?.[id]);
  } catch {
    return false;
  }
}

async function assertPosterAsset(id: string) {
  const poster = await query<{ id: string; media_type: string }>(
    'SELECT id, media_type FROM site_media_assets WHERE id = $1 AND is_active = true',
    [id]
  );
  if (!poster.rows[0] || poster.rows[0].media_type !== 'image') {
    throw new AppError(400, 'Video poster must reference an active image.', 'SITE_MEDIA_POSTER_INVALID');
  }
}

function detectSupportedMedia(buffer: Buffer): SupportedMedia | null {
  if (buffer.length < 12) return null;
  if (looksLikeExecutableOrMarkup(buffer)) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mediaType: 'image', mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mediaType: 'image', mimeType: 'image/png', extension: 'png' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mediaType: 'image', mimeType: 'image/webp', extension: 'webp' };
  }
  if (
    buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
    (buffer.indexOf(Buffer.from('moov')) >= 0 || buffer.indexOf(Buffer.from('mdat')) >= 0)
  ) {
    return { mediaType: 'video', mimeType: 'video/mp4', extension: 'mp4' };
  }
  if (
    buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) &&
    buffer.subarray(0, Math.min(buffer.length, 4096)).toString('ascii').toLowerCase().includes('webm')
  ) {
    return { mediaType: 'video', mimeType: 'video/webm', extension: 'webm' };
  }
  return null;
}

function looksLikeExecutableOrMarkup(buffer: Buffer) {
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) return true;
  if (buffer.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) return true;
  if (buffer.subarray(0, 2).toString('ascii') === '#!') return true;
  const text = buffer.subarray(0, Math.min(buffer.length, 512)).toString('utf8').trimStart().toLowerCase();
  return text.startsWith('<!doctype') || text.startsWith('<html') || text.startsWith('<script') || text.startsWith('<?php');
}

function toAdminMedia(row: StoredMediaRow) {
  const variants = parseVariants(row.variants);
  return {
    id: row.id,
    originalName: row.original_name,
    mediaType: row.media_type,
    mimeType: row.mime_type,
    byteSize: Number(row.byte_size),
    width: row.width === null ? null : Number(row.width),
    height: row.height === null ? null : Number(row.height),
    durationSeconds: row.duration_seconds === null ? null : Number(row.duration_seconds),
    altText: row.alt_text,
    focalX: Number(row.focal_x),
    focalY: Number(row.focal_y),
    focalMobileX: Number(row.focal_mobile_x),
    focalMobileY: Number(row.focal_mobile_y),
    posterAssetId: row.poster_asset_id,
    isActive: Boolean(row.is_active),
    url: `/api/internal/website-admin/media/${row.id}/primary`,
    thumbnailUrl: variants.thumbnail ? `/api/internal/website-admin/media/${row.id}/thumbnail` : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parseVariants(value: string) {
  try {
    return JSON.parse(value) as Record<string, string>;
  } catch {
    return {};
  }
}

function sanitizeOriginalName(name: string) {
  return path.basename(name).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 180) || 'media';
}

async function insertMediaAudit(
  execute: typeof query,
  userId: string,
  action: string,
  resourceId: string,
  metadata: Record<string, unknown>
) {
  await execute(
    `INSERT INTO audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
     VALUES($1,$2,'site_media_asset',$3,$4)`,
    [userId, action, resourceId, JSON.stringify(metadata)]
  );
}
