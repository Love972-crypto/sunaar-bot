import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';
import { errorHandler } from '../utils/errors.js';
import { resolveProjectPath } from '../utils/paths.js';

const queryMock = vi.hoisted(() => vi.fn());
const clientQueryMock = vi.hoisted(() => vi.fn());
const withTransactionMock = vi.hoisted(() => vi.fn());
const queueDocumentVectorSyncMock = vi.hoisted(() => vi.fn());
const reconcileDocumentVectorSyncMock = vi.hoisted(() => vi.fn());
const processDocumentMock = vi.hoisted(() => vi.fn());
const createAndIngestDocumentMock = vi.hoisted(() => vi.fn());
const auditLogMock = vi.hoisted(() => vi.fn());
const learningRegistryStatusMock = vi.hoisted(() => vi.fn());
const learningQueueStatusMock = vi.hoisted(() => vi.fn());
const learningReviewDashboardMock = vi.hoisted(() => vi.fn());
const getOwnerVerifiedGoldRatesMock = vi.hoisted(() => vi.fn());
const saveOwnerVerifiedGoldRatesMock = vi.hoisted(() => vi.fn());
const authUserMock = vi.hoisted(() => ({
  current: {
    id: 'manager-1',
    email: 'manager@example.com',
    fullName: 'QA Manager',
    role: 'manager',
    accessRank: 2
  } as AuthUser
}));

vi.mock('../config.js', () => ({
  config: { UPLOAD_DIR: 'output/test-internal-document-uploads', MAX_UPLOAD_MB: 10, NODE_ENV: 'test' }
}));

vi.mock('../db.js', () => ({ query: queryMock, withTransaction: withTransactionMock }));
vi.mock('../security/auth.js', () => ({
  requireAuth(req: Request, _res: Response, next: NextFunction) {
    req.user = authUserMock.current;
    next();
  },
  requireRoleRank: () => (_req: Request, _res: Response, next: NextFunction) => next()
}));
vi.mock('../services/auditService.js', () => ({ auditLog: auditLogMock }));
vi.mock('../services/analyticsService.js', () => ({ analyticsSummary: vi.fn(), runAnalyticsTemplate: vi.fn() }));
vi.mock('../services/chatService.js', () => ({ handleChat: vi.fn() }));
vi.mock('../services/ingestionService.js', () => ({
  createAndIngestDocument: createAndIngestDocumentMock,
  processDocument: processDocumentMock
}));
vi.mock('../services/businessDataService.js', () => ({ importBusinessDataset: vi.fn(), requiredColumns: vi.fn(() => []) }));
vi.mock('../services/healthService.js', () => ({ getSystemHealth: vi.fn() }));
vi.mock('../services/liveGoldRateService.js', () => ({
  getOwnerVerifiedGoldRates: getOwnerVerifiedGoldRatesMock,
  saveOwnerVerifiedGoldRates: saveOwnerVerifiedGoldRatesMock
}));
vi.mock('../services/learningModelRegistryService.js', () => ({
  getShadowLearningRegistryStatus: learningRegistryStatusMock
}));
vi.mock('../services/learningReviewService.js', () => ({
  learningReviewFilters: ['pending', 'review', 'trusted', 'disagree', 'reviewed', 'all'],
  getLearningReviewDashboard: learningReviewDashboardMock
}));
vi.mock('../services/learningShadowService.js', () => ({
  getLearningShadowQueueStatus: learningQueueStatusMock
}));
vi.mock('../services/documentVectorSyncService.js', () => ({
  queueDocumentVectorSync: queueDocumentVectorSyncMock,
  reconcileDocumentVectorSync: reconcileDocumentVectorSyncMock
}));

describe('internal document metadata routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authUserMock.current = {
      id: 'manager-1',
      email: 'manager@example.com',
      fullName: 'QA Manager',
      role: 'manager',
      accessRank: 2
    };
    queryMock.mockResolvedValue({ rows: [], rowCount: 1 });
    withTransactionMock.mockImplementation(async (work: (client: { query: typeof clientQueryMock }) => Promise<unknown>) =>
      work({ query: clientQueryMock })
    );
    clientQueryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT access_level FROM documents')) {
        return { rows: [{ access_level: 'staff' }], rowCount: 1 };
      }
      return sql.includes('UPDATE documents')
        ? {
            rows: [
              {
                id: 'document-1',
                access_level: 'staff',
                document_category: 'policy',
                business_area: 'operations',
                is_active: 1
              }
            ],
            rowCount: 1
          }
        : { rows: [], rowCount: 1 };
    });
    queueDocumentVectorSyncMock.mockResolvedValue(1);
    reconcileDocumentVectorSyncMock.mockResolvedValue({ documentId: 'document-1', reconciledRevisions: 1 });
    processDocumentMock.mockResolvedValue('completed');
    auditLogMock.mockResolvedValue(undefined);
    learningRegistryStatusMock.mockResolvedValue({ mode: 'observe_only', productionRoutingEnabled: false });
    learningQueueStatusMock.mockReturnValue({ enabled: false, productionRoutingEnabled: false });
    learningReviewDashboardMock.mockResolvedValue({
      filter: 'pending',
      limit: 50,
      offset: 0,
      counts: { total: 0, pending: 0, review: 0, trusted: 0, disagree: 0, reviewed: 0 },
      routeOptions: [],
      items: []
    });
    getOwnerVerifiedGoldRatesMock.mockResolvedValue(null);
    saveOwnerVerifiedGoldRatesMock.mockResolvedValue({
      configured: true,
      stale: false,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      verifiedAt: '2026-08-12T06:00:00.000Z',
      expiresAt: '2026-08-13T06:00:00.000Z',
      updatedBy: { id: 'owner-1', email: 'owner@example.com', fullName: 'Store Owner' },
      source: 'internal_admin'
    });
  });

  it('lets authenticated staff view rate status but keeps the editor read-only below owner rank', async () => {
    getOwnerVerifiedGoldRatesMock.mockResolvedValueOnce({
      configured: true,
      stale: false,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      verifiedAt: '2026-08-12T06:00:00.000Z',
      expiresAt: '2026-08-13T06:00:00.000Z',
      updatedBy: { id: 'owner-1', email: 'owner@example.com', fullName: 'Store Owner' },
      source: 'internal_admin'
    });
    const app = await testApp();

    const response = await request(app).get('/api/internal/gold-rates');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      canEdit: false,
      configured: true,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 }
    });
  });

  it('blocks a manager from publishing public gold rates', async () => {
    const app = await testApp();

    const response = await request(app).put('/api/internal/gold-rates').send({
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 }
    });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(saveOwnerVerifiedGoldRatesMock).not.toHaveBeenCalled();
  });

  it('allows an owner to publish exactly three purity rates through the audited service', async () => {
    authUserMock.current = {
      id: 'owner-1',
      email: 'owner@example.com',
      fullName: 'Store Owner',
      role: 'owner',
      accessRank: 3
    };
    const app = await testApp();

    const response = await request(app).put('/api/internal/gold-rates').send({
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 }
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ canEdit: true, stale: false });
    expect(saveOwnerVerifiedGoldRatesMock).toHaveBeenCalledWith(
      { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      { id: 'owner-1', email: 'owner@example.com', fullName: 'Store Owner' }
    );
  });

  it('rejects spoofed or extra fields in the owner rate payload', async () => {
    authUserMock.current = {
      id: 'owner-1',
      email: 'owner@example.com',
      fullName: 'Store Owner',
      role: 'owner',
      accessRank: 3
    };
    const app = await testApp();

    const response = await request(app).put('/api/internal/gold-rates').send({
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500, updatedBy: 'attacker' },
      source: 'public_user'
    });

    expect(response.status).toBe(400);
    expect(saveOwnerVerifiedGoldRatesMock).not.toHaveBeenCalled();
  });

  it('updates parent, chunk, and vector access metadata together', async () => {
    const app = await testApp();
    const response = await request(app).patch('/api/internal/documents/document-1').send({
      access_level: 'staff',
      document_category: 'policy',
      business_area: 'operations'
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 'document-1', access_level: 'staff' });
    const chunkUpdate = clientQueryMock.mock.calls.find(([sql]) => String(sql).includes('UPDATE document_chunks'));
    expect(chunkUpdate?.[0]).toContain('access_level = COALESCE($2, access_level)');
    expect(chunkUpdate?.[1]).toEqual(['document-1', 'staff', null, 'policy', 'operations']);
    expect(queueDocumentVectorSyncMock).toHaveBeenCalledWith(
      expect.objectContaining({ query: clientQueryMock }),
      'document-1',
      'metadata'
    );
    expect(reconcileDocumentVectorSyncMock).toHaveBeenCalledWith('document-1');
  });

  it('returns 404 and does not touch vectors for a missing document', async () => {
    clientQueryMock.mockResolvedValue({ rows: [], rowCount: 0 });
    const app = await testApp();

    const response = await request(app).patch('/api/internal/documents/missing').send({ access_level: 'staff' });

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'DOCUMENT_NOT_FOUND' });
    expect(queueDocumentVectorSyncMock).not.toHaveBeenCalled();
    expect(reconcileDocumentVectorSyncMock).not.toHaveBeenCalled();
    expect(auditLogMock).not.toHaveBeenCalled();
  });

  it('deactivates parent and chunks and queues vector sync in one transaction', async () => {
    const app = await testApp();

    const response = await request(app).delete('/api/internal/documents/document-1');

    expect(response.status).toBe(204);
    expect(clientQueryMock).toHaveBeenCalledWith('UPDATE documents SET is_active = false, updated_at = now() WHERE id = $1 RETURNING id', [
      'document-1'
    ]);
    expect(clientQueryMock).toHaveBeenCalledWith('UPDATE document_chunks SET is_active = false WHERE document_id = $1', [
      'document-1'
    ]);
    expect(queueDocumentVectorSyncMock).toHaveBeenCalledWith(
      expect.objectContaining({ query: clientQueryMock }),
      'document-1',
      'metadata'
    );
    expect(reconcileDocumentVectorSyncMock).toHaveBeenCalledWith('document-1');
  });

  it('does not publish or audit when the transactional delete rolls back', async () => {
    clientQueryMock.mockResolvedValueOnce({ rows: [{ access_level: 'staff' }], rowCount: 1 });
    clientQueryMock.mockResolvedValueOnce({ rows: [{ id: 'document-1' }], rowCount: 1 });
    clientQueryMock.mockRejectedValueOnce(new Error('chunk update rejected'));
    const app = await testApp();

    const response = await request(app).delete('/api/internal/documents/document-1');

    expect(response.status).toBe(500);
    expect(queueDocumentVectorSyncMock).not.toHaveBeenCalled();
    expect(reconcileDocumentVectorSyncMock).not.toHaveBeenCalled();
    expect(auditLogMock).not.toHaveBeenCalled();
  });

  it('rejects explicit reactivation before opening a transaction', async () => {
    const app = await testApp();

    const response = await request(app).patch('/api/internal/documents/document-1').send({ is_active: true });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'DOCUMENT_REACTIVATION_UNSUPPORTED' });
    expect(withTransactionMock).not.toHaveBeenCalled();
    expect(reconcileDocumentVectorSyncMock).not.toHaveBeenCalled();
  });

  it('rejects reprocessing an inactive document', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: 'document-1', access_level: 'staff', is_active: 0, source_file_name: 'facts.csv' }],
      rowCount: 1
    });
    const app = await testApp();

    const response = await request(app).post('/api/internal/documents/document-1/reprocess');

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'DOCUMENT_INACTIVE' });
    expect(processDocumentMock).not.toHaveBeenCalled();
  });

  it('blocks showroom managers from mutating document metadata', async () => {
    authUserMock.current = {
      id: 'showroom-manager-1',
      email: 'showroom@example.com',
      fullName: 'Showroom Manager',
      role: 'showroom_manager',
      accessRank: 2
    };
    const app = await testApp();

    const response = await request(app).patch('/api/internal/documents/document-1').send({ access_level: 'public' });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(withTransactionMock).not.toHaveBeenCalled();
  });

  it('blocks managers from elevating documents above their access rank', async () => {
    const app = await testApp();

    const response = await request(app).patch('/api/internal/documents/document-1').send({ access_level: 'owner' });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(withTransactionMock).not.toHaveBeenCalled();
  });

  it('blocks managers from mutating an existing owner document', async () => {
    clientQueryMock.mockResolvedValueOnce({ rows: [{ access_level: 'owner' }], rowCount: 1 });
    const app = await testApp();

    const response = await request(app).patch('/api/internal/documents/document-1').send({ document_category: 'public FAQ' });

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(queueDocumentVectorSyncMock).not.toHaveBeenCalled();
  });

  it('filters document metadata to the authenticated user access levels', async () => {
    authUserMock.current = {
      id: 'staff-1',
      email: 'staff@example.com',
      fullName: 'Sales Staff',
      role: 'sales_staff',
      accessRank: 1
    };
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const app = await testApp();

    const response = await request(app).get('/api/internal/documents');

    expect(response.status).toBe(200);
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('WHERE access_level IN ($1, $2)'), ['public', 'staff']);
  });

  it('removes a rejected document upload from temporary storage', async () => {
    authUserMock.current = {
      id: 'showroom-manager-1',
      email: 'showroom@example.com',
      fullName: 'Showroom Manager',
      role: 'showroom_manager',
      accessRank: 2
    };
    const uploadDir = resolveProjectPath('output/test-internal-document-uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    const before = (await fs.readdir(uploadDir)).sort();
    const app = await testApp();

    const response = await request(app)
      .post('/api/internal/documents/upload')
      .field('document_category', 'policy')
      .field('business_area', 'operations')
      .field('access_level', 'public')
      .attach('file', Buffer.from('temporary upload'), 'policy.txt');

    expect(response.status).toBe(403);
    expect((await fs.readdir(uploadDir)).sort()).toEqual(before);
    expect(createAndIngestDocumentMock).not.toHaveBeenCalled();
  });

  it('rejects feedback for a message outside the authenticated user internal sessions', async () => {
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const app = await testApp();

    const response = await request(app).post('/api/internal/feedback').send({
      messageId: 'someone-elses-message',
      rating: 'incorrect'
    });

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'CHAT_MESSAGE_NOT_FOUND' });
    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(String(queryMock.mock.calls[0]?.[0])).toContain("cm.role = 'assistant'");
    expect(String(queryMock.mock.calls[0]?.[0])).toContain("cs.mode = 'internal'");
  });

  it('stores feedback after verifying access to the internal assistant message', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM chat_messages cm')) return { rows: [{ id: 'assistant-message-1' }], rowCount: 1 };
      if (sql.includes('INSERT INTO bot_feedback')) return { rows: [{ id: 'feedback-1' }], rowCount: 1 };
      throw new Error(`Unexpected feedback query: ${sql}`);
    });
    const app = await testApp();

    const response = await request(app).post('/api/internal/feedback').send({
      messageId: 'assistant-message-1',
      rating: 'correct',
      note: 'Verified against policy'
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: 'feedback-1' });
    expect(queryMock).toHaveBeenLastCalledWith(
      expect.stringContaining('INSERT INTO bot_feedback'),
      ['assistant-message-1', 'manager-1', 'correct', 'Verified against policy']
    );
  });

  it('requires a corrected route for an incorrect public-answer learning review', async () => {
    const app = await testApp();

    const response = await request(app).post('/api/internal/learning/reviews').send({
      messageId: 'public-assistant-1',
      decision: 'incorrect'
    });

    expect(response.status).toBe(400);
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('returns the authenticated learning review queue with validated filters', async () => {
    learningReviewDashboardMock.mockResolvedValueOnce({
      filter: 'review',
      limit: 25,
      offset: 5,
      counts: { total: 4, pending: 2, review: 2, trusted: 2, disagree: 0, reviewed: 0 },
      routeOptions: ['gold_weight_estimate'],
      items: [{ id: 'prediction-1' }]
    });
    const app = await testApp();

    const response = await request(app).get('/api/internal/learning/reviews?filter=review&limit=25&offset=5');

    expect(response.status).toBe(200);
    expect(response.body.items).toEqual([{ id: 'prediction-1' }]);
    expect(learningReviewDashboardMock).toHaveBeenCalledWith({ filter: 'review', limit: 25, offset: 5 });
  });

  it('rejects unsupported learning review filters before querying the dashboard', async () => {
    const app = await testApp();

    const response = await request(app).get('/api/internal/learning/reviews?filter=unsafe_sql');

    expect(response.status).toBe(400);
    expect(learningReviewDashboardMock).not.toHaveBeenCalled();
  });

  it('stores an authenticated corrected route for a public assistant message', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM chat_messages assistant')) {
        return { rows: [{ id: 'public-assistant-1' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO learning_review_decisions')) {
        return { rows: [{ id: 'review-1' }], rowCount: 1 };
      }
      throw new Error(`Unexpected learning review query: ${sql}`);
    });
    const app = await testApp();

    const response = await request(app).post('/api/internal/learning/reviews').send({
      messageId: 'public-assistant-1',
      decision: 'incorrect',
      correctedRoute: 'policy_gap',
      note: 'Online order must use the store-only policy.'
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: 'review-1' });
    expect(queryMock).toHaveBeenLastCalledWith(
      expect.stringContaining('INSERT INTO learning_review_decisions'),
      [
        'public-assistant-1',
        'manager-1',
        'incorrect',
        'policy_gap',
        'Online order must use the store-only policy.'
      ]
    );
    expect(auditLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'learning.reviewed',
        resourceId: 'public-assistant-1',
        metadata: { decision: 'incorrect', correctedRoute: 'policy_gap' }
      })
    );
  });
});

async function testApp() {
  const { default: router } = await import('../routes/internalRoutes.js');
  const app = express();
  app.use(express.json());
  app.use('/api/internal', router);
  app.use(errorHandler);
  return app;
}
