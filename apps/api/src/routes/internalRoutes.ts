import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { query, withTransaction } from '../db.js';
import { requireAuth, requireRoleRank } from '../security/auth.js';
import { allowedAccessLevelsForUser, canManageDocuments } from '../security/accessControl.js';
import { auditLog } from '../services/auditService.js';
import { analyticsSummary, runAnalyticsTemplate } from '../services/analyticsService.js';
import { handleChat } from '../services/chatService.js';
import { createAndIngestDocument, processDocument } from '../services/ingestionService.js';
import { importBusinessDataset, requiredColumns } from '../services/businessDataService.js';
import { getSystemHealth } from '../services/healthService.js';
import {
  getOwnerVerifiedGoldRates,
  saveOwnerVerifiedGoldRates
} from '../services/liveGoldRateService.js';
import { getShadowLearningRegistryStatus } from '../services/learningModelRegistryService.js';
import {
  getLearningReviewDashboard,
  learningReviewFilters
} from '../services/learningReviewService.js';
import { getLearningShadowQueueStatus } from '../services/learningShadowService.js';
import {
  queueDocumentVectorSync,
  reconcileDocumentVectorSync
} from '../services/documentVectorSyncService.js';
import { AppError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import type { AccessLevel, AuthUser } from '../types.js';
import { resolveProjectPath } from '../utils/paths.js';
import websiteAdminRoutes from './websiteAdminRoutes.js';

const router = Router();
const upload = multer({
  dest: resolveProjectPath(config.UPLOAD_DIR),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024 }
});

router.use(requireAuth);
router.use('/website-admin', websiteAdminRoutes);

router.get(
  '/health',
  requireRoleRank(1),
  asyncHandler(async (_req, res) => {
    res.json(await getSystemHealth());
  })
);

router.get(
  '/gold-rates',
  requireRoleRank(1),
  asyncHandler(async (req, res) => {
    const current = await getOwnerVerifiedGoldRates();
    res.json({
      configured: Boolean(current?.configured),
      stale: current?.stale ?? true,
      ratesPer10g: current?.ratesPer10g ?? { '24kt': null, '22kt': null, '18kt': null },
      verifiedAt: current?.verifiedAt ?? null,
      expiresAt: current?.expiresAt ?? null,
      updatedBy: current?.updatedBy ?? null,
      source: current?.source ?? 'internal_admin',
      canEdit: (req.user?.accessRank ?? 0) >= 3
    });
  })
);

const goldRateUpdateSchema = z.object({
  ratesPer10g: z.object({
    '24kt': z.number().int(),
    '22kt': z.number().int(),
    '18kt': z.number().int()
  }).strict()
}).strict();

router.put(
  '/gold-rates',
  requireRoleRank(3),
  asyncHandler(async (req, res) => {
    const user = requireGoldRateOwner(req.user);
    const input = goldRateUpdateSchema.parse(req.body);
    const saved = await saveOwnerVerifiedGoldRates(input.ratesPer10g, {
      id: user.id,
      email: user.email,
      fullName: user.fullName
    });
    res.json({ ...saved, canEdit: true });
  })
);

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
    const canSeeAll = (req.user?.accessRank ?? 0) >= 3;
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
    const canSeeAll = (req.user?.accessRank ?? 0) >= 3;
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
    let uploadAccepted = false;
    try {
      const user = requireDocumentManager(req.user);
      const body = z
        .object({
          document_category: z.string().min(1),
          business_area: z.string().min(1),
          access_level: z.enum(['public', 'staff', 'manager', 'owner', 'admin_only']),
          version: z.string().default('1')
        })
        .parse(req.body);
      assertDocumentAccessAllowed(user, body.access_level);
      uploadAccepted = true;

      const document = await createAndIngestDocument({
        filePath: req.file.path,
        originalName: req.file.originalname,
        uploadedBy: user.id,
        documentCategory: body.document_category,
        businessArea: body.business_area,
        accessLevel: body.access_level,
        version: body.version
      });
      res.status(201).json(document);
    } finally {
      if (!uploadAccepted) await fs.unlink(req.file.path).catch(() => {});
    }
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
    try {
      const dataset = await importBusinessDataset({
        filePath: req.file.path,
        originalName: req.file.originalname,
        datasetType: body.dataset_type,
        user: req.user
      });
      res.status(201).json(dataset);
    } finally {
      await fs.unlink(req.file.path).catch(() => {});
    }
  })
);

router.get(
  '/documents',
  requireRoleRank(1),
  asyncHandler(async (req, res) => {
    const accessLevels = allowedAccessLevelsForUser(req.user, 'internal');
    const placeholders = accessLevels.map((_, index) => `$${index + 1}`).join(', ');
    const result = await query(
      `SELECT id, source_file_name, source_type, document_category, business_area, access_level,
              version, is_active, chunk_count, embedding_status, created_at, updated_at
       FROM documents
       WHERE access_level IN (${placeholders})
       ORDER BY created_at DESC
       LIMIT 200`,
      accessLevels
    );
    res.json(result.rows);
  })
);

router.patch(
  '/documents/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const user = requireDocumentManager(req.user);
    const body = z
      .object({
        access_level: z.enum(['public', 'staff', 'manager', 'owner', 'admin_only']).optional(),
        is_active: z.boolean().optional(),
        document_category: z.string().optional(),
        business_area: z.string().optional()
      })
      .parse(req.body);
    if (body.access_level) assertDocumentAccessAllowed(user, body.access_level);
    if (body.is_active === true) {
      throw new AppError(
        409,
        'Document reactivation is not available until metadata and vectors can be reactivated atomically',
        'DOCUMENT_REACTIVATION_UNSUPPORTED'
      );
    }
    const params = [
      req.params.id,
      body.access_level ?? null,
      body.is_active ?? null,
      body.document_category ?? null,
      body.business_area ?? null
    ];
    const result = await withTransaction(async (client) => {
      const current = await client.query<{ access_level: AccessLevel }>('SELECT access_level FROM documents WHERE id = $1', [
        req.params.id
      ]);
      if (!current.rows[0]) return null;
      assertDocumentAccessAllowed(user, current.rows[0].access_level);
      const updated = await client.query(
        `UPDATE documents
         SET access_level = COALESCE($2, access_level),
             is_active = COALESCE($3, is_active),
             document_category = COALESCE($4, document_category),
             business_area = COALESCE($5, business_area),
             updated_at = now()
         WHERE id = $1
         RETURNING *`,
        params
      );
      if (!updated.rows[0]) return null;
      await client.query(
        `UPDATE document_chunks
         SET access_level = COALESCE($2, access_level),
             is_active = CASE WHEN $3 = false THEN false ELSE is_active END,
             document_category = COALESCE($4, document_category),
             business_area = COALESCE($5, business_area)
         WHERE document_id = $1`,
        params
      );
      await queueDocumentVectorSync(client, req.params.id, 'metadata');
      return updated.rows[0];
    });
    const document = result;
    if (!document) throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
    await reconcileDocumentVectorSync(req.params.id);
    await auditLog({ actorUserId: req.user?.id, action: 'document.updated', resourceType: 'document', resourceId: req.params.id });
    res.json(document);
  })
);

router.delete(
  '/documents/:id',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const user = requireDocumentManager(req.user);
    const deactivated = await withTransaction(async (client) => {
      const current = await client.query<{ access_level: AccessLevel }>('SELECT access_level FROM documents WHERE id = $1', [
        req.params.id
      ]);
      if (!current.rows[0]) return false;
      assertDocumentAccessAllowed(user, current.rows[0].access_level);
      const document = await client.query(
        'UPDATE documents SET is_active = false, updated_at = now() WHERE id = $1 RETURNING id',
        [req.params.id]
      );
      if (!document.rows[0]) return false;
      await client.query('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [req.params.id]);
      await queueDocumentVectorSync(client, req.params.id, 'metadata');
      return true;
    });
    if (!deactivated) {
      res.status(204).send();
      return;
    }
    await reconcileDocumentVectorSync(req.params.id);
    await auditLog({ actorUserId: req.user?.id, action: 'document.deactivated', resourceType: 'document', resourceId: req.params.id });
    res.status(204).send();
  })
);

router.post(
  '/documents/:id/reprocess',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const user = requireDocumentManager(req.user);
    const result = await query('SELECT * FROM documents WHERE id = $1', [req.params.id]);
    const document = result.rows[0];
    if (!document) throw new AppError(404, 'Document not found', 'DOCUMENT_NOT_FOUND');
    assertDocumentAccessAllowed(user, document.access_level as AccessLevel);
    if (!Boolean(document.is_active)) {
      throw new AppError(409, 'Inactive documents cannot be reprocessed', 'DOCUMENT_INACTIVE');
    }
    const filePath = document.storage_path ?? path.join(resolveProjectPath(config.UPLOAD_DIR), document.source_file_name);
    await fs.access(filePath).catch(() => {
      throw new AppError(409, 'Original upload file is not available for reprocessing', 'UPLOAD_MISSING');
    });
    await processDocument(req.params.id, {
      filePath,
      originalName: document.source_file_name,
      uploadedBy: user.id,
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

router.get(
  '/learning/status',
  requireRoleRank(2),
  asyncHandler(async (_req, res) => {
    res.json({
      registry: await getShadowLearningRegistryStatus(),
      queue: getLearningShadowQueueStatus()
    });
  })
);

router.get(
  '/learning/reviews',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const input = z
      .object({
        filter: z.enum(learningReviewFilters).default('pending'),
        limit: z.coerce.number().int().min(1).max(100).default(50),
        offset: z.coerce.number().int().min(0).default(0)
      })
      .parse(req.query);
    res.json(await getLearningReviewDashboard(input));
  })
);

router.post(
  '/learning/reviews',
  requireRoleRank(2),
  asyncHandler(async (req, res) => {
    const input = z
      .object({
        messageId: z.string().min(1),
        decision: z.enum(['correct', 'incorrect', 'needs_update']),
        correctedRoute: z.string().regex(/^[a-z][a-z0-9_]{1,79}$/).optional(),
        note: z.string().max(1000).optional()
      })
      .superRefine((value, context) => {
        if (value.decision === 'incorrect' && !value.correctedRoute) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['correctedRoute'],
            message: 'correctedRoute is required when a public answer route is incorrect.'
          });
        }
      })
      .parse(req.body);
    const message = await query<{ id: string }>(
      `SELECT assistant.id
       FROM chat_messages assistant
       JOIN chat_sessions session ON session.id = assistant.session_id
       WHERE assistant.id = $1
         AND assistant.role = 'assistant'
         AND session.mode = 'public'
       LIMIT 1`,
      [input.messageId]
    );
    if (!message.rows[0]) throw new AppError(404, 'Public chat message not found', 'PUBLIC_CHAT_MESSAGE_NOT_FOUND');
    const result = await query<{ id: string }>(
      `INSERT INTO learning_review_decisions(
         assistant_message_id, reviewer_user_id, decision, corrected_route, note
       )
       VALUES($1,$2,$3,$4,$5)
       RETURNING id`,
      [input.messageId, req.user!.id, input.decision, input.correctedRoute ?? null, input.note ?? null]
    );
    await auditLog({
      actorUserId: req.user!.id,
      action: 'learning.reviewed',
      resourceType: 'chat_message',
      resourceId: input.messageId,
      metadata: { decision: input.decision, correctedRoute: input.correctedRoute ?? null }
    });
    res.status(201).json({ id: result.rows[0].id });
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
    const message = await query<{ id: string }>(
      `SELECT cm.id
       FROM chat_messages cm
       JOIN chat_sessions cs ON cs.id = cm.session_id
       WHERE cm.id = $1
         AND cm.role = 'assistant'
         AND cs.mode = 'internal'
         AND (cs.user_id = $2 OR $3 >= 3)
       LIMIT 1`,
      [input.messageId, req.user?.id, req.user?.accessRank ?? 0]
    );
    if (!message.rows[0]) throw new AppError(404, 'Chat message not found', 'CHAT_MESSAGE_NOT_FOUND');
    const result = await query<{ id: string }>(
      'INSERT INTO bot_feedback(message_id, user_id, rating, note) VALUES ($1,$2,$3,$4) RETURNING id',
      [input.messageId, req.user?.id, input.rating, input.note ?? null]
    );
    res.status(201).json({ id: result.rows[0].id });
  })
);

function requireDocumentManager(user: AuthUser | undefined): AuthUser {
  if (!user || !canManageDocuments(user)) throw new AppError(403, 'Insufficient permission', 'FORBIDDEN');
  return user;
}

function requireGoldRateOwner(user: AuthUser | undefined): AuthUser {
  if (!user || user.accessRank < 3) throw new AppError(403, 'Owner or administrator permission is required.', 'FORBIDDEN');
  return user;
}

function assertDocumentAccessAllowed(user: AuthUser, accessLevel: AccessLevel) {
  if (!allowedAccessLevelsForUser(user, 'internal').includes(accessLevel)) {
    throw new AppError(403, 'Document access level exceeds your permission', 'FORBIDDEN');
  }
}

export default router;
