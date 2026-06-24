import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { requireAuth, requireRoleRank } from '../security/auth.js';
import { canManageDocuments } from '../security/accessControl.js';
import { auditLog } from '../services/auditService.js';
import { analyticsSummary, runAnalyticsTemplate } from '../services/analyticsService.js';
import { handleChat } from '../services/chatService.js';
import { createAndIngestDocument, processDocument } from '../services/ingestionService.js';
import { importBusinessDataset, requiredColumns } from '../services/businessDataService.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import type { AccessLevel } from '../types.js';
import { resolveProjectPath } from '../utils/paths.js';

const router = Router();
const upload = multer({
  dest: resolveProjectPath(config.UPLOAD_DIR),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024 }
});

router.use(requireAuth);

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  sessionId: z.string().min(1).optional()
});

router.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const input = chatSchema.parse(req.body);
    const answer = await handleChat({ message: input.message, mode: 'internal', user: req.user, sessionId: input.sessionId });
    res.json(answer);
  })
);

router.get(
  '/chat-sessions',
  asyncHandler(async (req, res) => {
    const canSeeAll = (req.user?.accessRank ?? 0) >= 2;
    const result = canSeeAll
      ? await query(
          `SELECT cs.id, cs.title, cs.mode, cs.created_at, cs.updated_at,
                  u.email AS user_email,
                  (SELECT content FROM chat_messages WHERE session_id = cs.id ORDER BY created_at DESC LIMIT 1) AS last_message
           FROM chat_sessions cs
           LEFT JOIN users u ON u.id = cs.user_id
           ORDER BY cs.updated_at DESC
           LIMIT 300`
        )
      : await query(
          `SELECT cs.id, cs.title, cs.mode, cs.created_at, cs.updated_at,
                  u.email AS user_email,
                  (SELECT content FROM chat_messages WHERE session_id = cs.id ORDER BY created_at DESC LIMIT 1) AS last_message
           FROM chat_sessions cs
           LEFT JOIN users u ON u.id = cs.user_id
           WHERE cs.user_id = $1
           ORDER BY cs.updated_at DESC
           LIMIT 100`,
          [req.user?.id]
        );
    res.json(result.rows);
  })
);

router.get(
  '/chat-sessions/:id',
  asyncHandler(async (req, res) => {
    const canSeeAll = (req.user?.accessRank ?? 0) >= 2;
    const result = canSeeAll
      ? await query(
          `SELECT cm.*, cs.mode, u.email AS user_email
           FROM chat_messages cm
           JOIN chat_sessions cs ON cs.id = cm.session_id
           LEFT JOIN users u ON u.id = cs.user_id
           WHERE cs.id = $1
           ORDER BY cm.created_at ASC`,
          [req.params.id]
        )
      : await query(
          `SELECT cm.*, cs.mode, u.email AS user_email
           FROM chat_messages cm
           JOIN chat_sessions cs ON cs.id = cm.session_id
           LEFT JOIN users u ON u.id = cs.user_id
           WHERE cs.id = $1 AND cs.user_id = $2
           ORDER BY cm.created_at ASC`,
          [req.params.id, req.user?.id]
        );
    res.json(result.rows);
  })
);

router.post(
  '/documents/upload',
  requireRoleRank(2),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file || !req.user) throw new AppError(400, 'File is required', 'FILE_REQUIRED');
    if (!canManageDocuments(req.user)) throw new AppError(403, 'Insufficient permission', 'FORBIDDEN');

    const body = z
      .object({
        document_category: z.string().min(1),
        business_area: z.string().min(1),
        access_level: z.enum(['public', 'staff', 'manager', 'owner', 'admin_only']),
        version: z.string().default('1')
      })
      .parse(req.body);

    const document = await createAndIngestDocument({
      filePath: req.file.path,
      originalName: req.file.originalname,
      uploadedBy: req.user.id,
      documentCategory: body.document_category,
      businessArea: body.business_area,
      accessLevel: body.access_level,
      version: body.version
    });
    res.status(201).json(document);
  })
);

router.get('/business-data/required-columns', requireRoleRank(2), (_req, res) => {
  res.json(requiredColumns());
});

router.post(
  '/business-data/upload',
  requireRoleRank(2),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file || !req.user) throw new AppError(400, 'File is required', 'FILE_REQUIRED');
    const body = z.object({ dataset_type: z.enum(['sales', 'stock', 'kitty', 'customers']) }).parse(req.body);
    const dataset = await importBusinessDataset({
      filePath: req.file.path,
      originalName: req.file.originalname,
      datasetType: body.dataset_type,
      user: req.user
    });
    res.status(201).json(dataset);
  })
);

router.get(
  '/documents',
  requireRoleRank(1),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT id, source_file_name, source_type, document_category, business_area, access_level,
              version, is_active, chunk_count, embedding_status, created_at, updated_at
       FROM documents
       ORDER BY created_at DESC
       LIMIT 200`
    );
    res.json(result.rows);
  })
);

router.patch(
  '/documents/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        access_level: z.enum(['public', 'staff', 'manager', 'owner', 'admin_only']).optional(),
        is_active: z.boolean().optional(),
        document_category: z.string().optional(),
        business_area: z.string().optional()
      })
      .parse(req.body);
    const result = await query(
      `UPDATE documents
       SET access_level = COALESCE($2, access_level),
           is_active = COALESCE($3, is_active),
           document_category = COALESCE($4, document_category),
           business_area = COALESCE($5, business_area),
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [req.params.id, body.access_level ?? null, body.is_active ?? null, body.document_category ?? null, body.business_area ?? null]
    );
    await auditLog({ actorUserId: req.user?.id, action: 'document.updated', resourceType: 'document', resourceId: req.params.id });
    res.json(result.rows[0]);
  })
);

router.delete(
  '/documents/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    await query('UPDATE documents SET is_active = false, updated_at = now() WHERE id = $1', [req.params.id]);
    await query('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [req.params.id]);
    await auditLog({ actorUserId: req.user?.id, action: 'document.deactivated', resourceType: 'document', resourceId: req.params.id });
    res.status(204).send();
  })
);

router.post(
  '/documents/:id/reprocess',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const result = await query('SELECT * FROM documents WHERE id = $1', [req.params.id]);
    const document = result.rows[0];
    if (!document) throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
    const filePath = document.storage_path ?? path.join(resolveProjectPath(config.UPLOAD_DIR), document.source_file_name);
    await fs.access(filePath).catch(() => {
      throw new AppError(409, 'Original upload file is not available for reprocessing', 'UPLOAD_MISSING');
    });
    await processDocument(req.params.id, {
      filePath,
      originalName: document.source_file_name,
      uploadedBy: req.user!.id,
      documentCategory: document.document_category,
      businessArea: document.business_area,
      accessLevel: document.access_level as AccessLevel,
      version: document.version
    });
    res.json({ id: req.params.id, status: 'reprocessed' });
  })
);

router.get('/analytics/summary', requireRoleRank(2), asyncHandler(async (_req, res) => res.json(await analyticsSummary())));

router.post(
  '/analytics/query',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const input = z.object({ templateName: z.string(), parameters: z.record(z.unknown()).default({}) }).parse(req.body);
    res.json(await runAnalyticsTemplate({ user: req.user!, templateName: input.templateName, parameters: input.parameters }));
  })
);

router.get(
  '/leads',
  requireRoleRank(2),
  asyncHandler(async (_req, res) => {
    const result = await query('SELECT * FROM leads ORDER BY created_at DESC LIMIT 500');
    res.json(result.rows);
  })
);

router.get(
  '/audit-logs',
  requireRoleRank(2),
  asyncHandler(async (_req, res) => {
    const result = await query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500');
    res.json(result.rows);
  })
);

router.post(
  '/feedback',
  asyncHandler(async (req, res) => {
    const input = z
      .object({
        messageId: z.string().min(1),
        rating: z.enum(['correct', 'incorrect', 'needs_update']),
        note: z.string().max(1000).optional()
      })
      .parse(req.body);
    const result = await query<{ id: string }>(
      'INSERT INTO bot_feedback(message_id, user_id, rating, note) VALUES ($1,$2,$3,$4) RETURNING id',
      [input.messageId, req.user?.id, input.rating, input.note ?? null]
    );
    res.status(201).json({ id: result.rows[0].id });
  })
);

export default router;
