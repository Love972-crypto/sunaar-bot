import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { requireRoleRank } from '../security/auth.js';
import {
  createSiteCollectionDraft,
  createSiteStoreDraft,
  getDraftSitePreview,
  getWebsiteAdminBootstrap,
  publishSiteDraft,
  rollbackSitePublication,
  updateSiteBusinessFactDraft,
  updateSiteCollectionDraft,
  updateSitePageDraft,
  updateSiteStoreDraft,
  validateSiteDraft
} from '../services/siteContentService.js';
import {
  siteBusinessFactValueSchema,
  siteCollectionContentSchema,
  sitePageContentSchema,
  siteStoreContentSchema
} from '../services/siteContentTypes.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  deactivateSiteMedia,
  getSiteMediaFile,
  saveSiteMediaUpload,
  updateSiteMediaMetadata
} from '../services/siteMediaService.js';

const router = Router();
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: config.MAX_UPLOAD_MB * 1024 * 1024 }
});

const orderedCollectionSchema = z
  .object({
    content: siteCollectionContentSchema,
    displayOrder: z.number().int().min(0).max(10_000),
    isVisible: z.boolean()
  })
  .strict();

const orderedStoreSchema = z
  .object({
    content: siteStoreContentSchema,
    displayOrder: z.number().int().min(0).max(10_000),
    isVisible: z.boolean()
  })
  .strict();

router.get(
  '/',
  requireRoleRank(1),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    res.json(await getWebsiteAdminBootstrap(req.user));
  })
);

router.get(
  '/preview',
  requireRoleRank(1),
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getDraftSitePreview());
  })
);

router.post(
  '/validate',
  requireRoleRank(2),
  asyncHandler(async (_req, res) => {
    const validation = await validateSiteDraft();
    res.json(validation);
  })
);

router.put(
  '/pages/:slug',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const content = sitePageContentSchema.parse(req.body);
    res.json(await updateSitePageDraft(req.params.slug, content, req.user.id));
  })
);

router.post(
  '/media',
  requireRoleRank(2),
  mediaUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    if (!req.file) throw new AppError(400, 'Media file is required.', 'SITE_MEDIA_FILE_REQUIRED');
    const metadata = z
      .object({
        altText: z.string().max(300).default(''),
        focalX: z.coerce.number().min(0).max(1).default(0.5),
        focalY: z.coerce.number().min(0).max(1).default(0.5),
        focalMobileX: z.coerce.number().min(0).max(1).optional(),
        focalMobileY: z.coerce.number().min(0).max(1).optional(),
        posterAssetId: z.string().min(1).nullable().optional()
      })
      .parse(req.body);
    const result = await saveSiteMediaUpload({ file: req.file, ...metadata, user: req.user });
    res.status(result.duplicate ? 200 : 201).json(result);
  })
);

router.patch(
  '/media/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = z
      .object({
        altText: z.string().max(300),
        focalX: z.number().min(0).max(1),
        focalY: z.number().min(0).max(1),
        focalMobileX: z.number().min(0).max(1).optional(),
        focalMobileY: z.number().min(0).max(1).optional(),
        posterAssetId: z.string().min(1).nullable().optional()
      })
      .strict()
      .parse(req.body);
    res.json(await updateSiteMediaMetadata(req.params.id, input, req.user));
  })
);

router.delete(
  '/media/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const deactivated = await deactivateSiteMedia(req.params.id, req.user);
    res.status(deactivated ? 204 : 404).send();
  })
);

router.get(
  '/media/:id/:variant',
  requireRoleRank(1),
  asyncHandler(async (req, res) => {
    const media = await getSiteMediaFile(req.params.id, req.params.variant, false);
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, no-cache');
    res.sendFile(media.absolutePath);
  })
);

router.post(
  '/collections',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = orderedCollectionSchema.parse(req.body);
    res.status(201).json(await createSiteCollectionDraft(input, req.user.id));
  })
);

router.put(
  '/collections/:slug',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = orderedCollectionSchema.parse(req.body);
    res.json(await updateSiteCollectionDraft(req.params.slug, input, req.user.id));
  })
);

router.put(
  '/business-facts/:key',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = z
      .object({
        label: z.string().min(1).max(160),
        category: z.string().min(1).max(80),
        value: siteBusinessFactValueSchema,
        isPublic: z.boolean(),
        sharedWithBot: z.boolean()
      })
      .strict()
      .parse(req.body);
    res.json(await updateSiteBusinessFactDraft(req.params.key, input, req.user.id));
  })
);

router.post(
  '/stores',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = orderedStoreSchema.parse(req.body);
    res.status(201).json(await createSiteStoreDraft(input, req.user.id));
  })
);

router.put(
  '/stores/:key',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const input = orderedStoreSchema.parse(req.body);
    res.json(await updateSiteStoreDraft(req.params.key, input, req.user.id));
  })
);

router.post(
  '/publish',
  requireRoleRank(3),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const result = await publishSiteDraft(req.user);
    res.status(result.published ? 201 : 409).json(result);
  })
);

router.post(
  '/publications/:id/rollback',
  requireRoleRank(3),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError(401, 'Authentication required.', 'AUTH_REQUIRED');
    const result = await rollbackSitePublication(req.params.id, req.user);
    res.status(result.rolledBack ? 201 : 409).json(result);
  })
);

export default router;
