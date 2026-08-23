import express from 'express';
import { Server } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
const auditLogMock = vi.hoisted(() => vi.fn());
const handleChatMock = vi.hoisted(() => vi.fn());
const getSunaarLiveGoldRateMock = vi.hoisted(() => vi.fn());
const getPublishedSiteSnapshotMock = vi.hoisted(() => vi.fn());
const getSiteMediaFileMock = vi.hoisted(() => vi.fn());

vi.mock('../db.js', () => ({
  query: queryMock
}));

vi.mock('../services/auditService.js', () => ({
  auditLog: auditLogMock
}));

vi.mock('../services/chatService.js', () => ({
  handleChat: handleChatMock,
  publicResponse: (answer: any) => answer
}));

vi.mock('../services/liveGoldRateService.js', () => ({
  getSunaarLiveGoldRate: getSunaarLiveGoldRateMock
}));

vi.mock('../services/siteContentService.js', () => ({
  getPublishedSiteSnapshot: getPublishedSiteSnapshotMock
}));

vi.mock('../services/siteMediaService.js', () => ({
  getSiteMediaFile: getSiteMediaFileMock
}));

describe('public lead routes', () => {
  beforeEach(() => {
    queryMock.mockReset();
    auditLogMock.mockReset();
    handleChatMock.mockReset();
    getSunaarLiveGoldRateMock.mockReset();
    getPublishedSiteSnapshotMock.mockReset();
    getPublishedSiteSnapshotMock.mockResolvedValue(null);
    getSiteMediaFileMock.mockReset();
  });

  it('serves only the active published stores and public business facts from Website Admin', async () => {
    getSunaarLiveGoldRateMock.mockResolvedValue(null);
    getPublishedSiteSnapshotMock.mockResolvedValue({
      schemaVersion: 1,
      version: 7,
      publishedAt: '2026-08-14T12:00:00.000Z',
      pages: {},
      collections: [],
      businessFacts: {
        'brand.name': { text: 'Sunaar The Jeweller' },
        'contact.whatsapp': { phone: '+91 7028970289', url: 'https://wa.me/917028970289' }
      },
      stores: [
        {
          key: 'jaipur',
          name: 'Jaipur showroom',
          city: 'Jaipur',
          address: 'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
          phone: '+91 9875932144',
          timing: '11:00 AM to 8:30 PM',
          pincode: '302001',
          email: 'jmi.sunaar@thestjgroup.com',
          directionsUrl: 'https://maps.example/jaipur',
          latitude: 26.916139,
          longitude: 75.810239,
          displayOrder: 0,
          isVisible: true
        },
        {
          key: 'pitampura',
          name: 'Hidden test showroom',
          city: 'Delhi',
          address: 'Hidden',
          phone: '+91 0000000000',
          timing: 'Hidden',
          displayOrder: 1,
          isVisible: false
        }
      ],
      media: {}
    });
    const server = await testServer();
    try {
      const [contextResponse, contentResponse] = await Promise.all([
        fetch(`${server.url}/api/public/site-context`),
        fetch(`${server.url}/api/public/site-content`)
      ]);
      const context = await contextResponse.json();
      const content = await contentResponse.json();

      expect(contextResponse.status).toBe(200);
      expect(context.showrooms).toEqual([
        expect.objectContaining({
          id: 'jaipur',
          name: 'Jaipur showroom',
          phone: '+91 9875932144',
          pincode: '302001',
          email: 'jmi.sunaar@thestjgroup.com',
          directionsUrl: 'https://maps.example/jaipur',
          latitude: 26.916139,
          longitude: 75.810239
        })
      ]);
      expect(JSON.stringify(context)).not.toContain('Hidden test showroom');
      expect(context.whatsappUrl).toBe('https://wa.me/917028970289');
      expect(contentResponse.headers.get('cache-control')).toContain('must-revalidate');
      expect(content.snapshot).toMatchObject({ version: 7 });
    } finally {
      await server.close();
    }
  });

  it('returns verified site context with a fresh rate and all canonical showrooms', async () => {
    getSunaarLiveGoldRateMock.mockResolvedValue({
      text: 'Rs. 91,000 (10g) 22kt',
      sourceUrl: 'https://sunaarbystj.com/',
      fetchedAt: '2026-07-26T09:00:00.000Z',
      fromCache: false,
      stale: false,
      rate22ktPerGram: 9100,
      valueSanityFail: false
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/site-context`);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.brandName).toBe('Sunaar The Jeweller');
      expect(body.goldRate).toEqual({
        rate22ktPerGram: 9100,
        rate22ktPer10g: 91000,
        ratesPer10g: { '22kt': 91000 },
        displayText: 'Rs. 91,000 (10g) 22kt',
        fetchedAt: '2026-07-26T09:00:00.000Z',
        sourceType: 'official_website'
      });
      expect(body.showrooms).toHaveLength(7);
      expect(body.showrooms).toContainEqual(
        expect.objectContaining({
          id: 'jaipur',
          name: 'Jaipur showroom',
          address:
            'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
          phone: '+91 9875932144'
        })
      );
      expect(body.showrooms).toContainEqual(expect.objectContaining({
        id: 'noida',
        name: 'Wave One, Sector 18',
        pincode: '201301',
        email: 'n18.sunaar@thestjgroup.com',
        phone: '+91 7028970289'
      }));
    } finally {
      await server.close();
    }
  });

  it('publishes all three fresh owner-verified purity rates without exposing admin identity', async () => {
    getSunaarLiveGoldRateMock.mockResolvedValue({
      text: "Today's Gold Rate: Rs.1,37,500/- (10g) 22kt",
      sourceUrl: 'sunaar://owner-verified-gold-rates',
      sourceType: 'owner_verified',
      fetchedAt: '2026-08-12T06:00:00.000Z',
      fromCache: true,
      stale: false,
      rate22ktPerGram: 13750,
      ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
      valueSanityFail: false
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/site-context`);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(body.goldRate).toMatchObject({
        ratesPer10g: { '24kt': 150000, '22kt': 137500, '18kt': 112500 },
        sourceType: 'owner_verified'
      });
      expect(JSON.stringify(body)).not.toMatch(/updatedBy|admin@example|owner@example/i);
    } finally {
      await server.close();
    }
  });

  it('does not expose stale or suspicious gold-rate numbers in public site context', async () => {
    getSunaarLiveGoldRateMock.mockResolvedValue({
      text: 'Rs. 90,000 (10g) 22kt',
      sourceUrl: 'https://sunaarbystj.com/',
      fetchedAt: '2026-07-25T09:00:00.000Z',
      fromCache: true,
      stale: true,
      rate22ktPerGram: 9000,
      valueSanityFail: false
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/site-context`);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.goldRate).toBeNull();
      expect(body.showrooms).toHaveLength(7);
    } finally {
      await server.close();
    }
  });

  async function testServer() {
    const { default: publicRoutes } = await import('../routes/publicRoutes.js');
    const { errorHandler } = await import('../utils/errors.js');
    const app = express();
    app.use(express.json());
    app.use('/api/public', publicRoutes);
    app.use(errorHandler);
    const server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a port.');
    return {
      url: `http://127.0.0.1:${address.port}`,
      close: () => new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
    };
  }

  it('issues a signed token for a new public chat session', async () => {
    handleChatMock.mockResolvedValue({ sessionId: 'public-session-1', messageId: 'message-1', answer: 'Hello' });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'hello' })
      });
      const body = await response.json();
      const { verifyPublicSessionToken } = await import('../security/publicSession.js');

      expect(response.status).toBe(200);
      expect(body.sessionId).toBe('public-session-1');
      expect(verifyPublicSessionToken(body.sessionId, body.sessionToken)).toBe(true);
      expect(handleChatMock).toHaveBeenCalledWith({ message: 'hello', mode: 'public', sessionId: undefined });
    } finally {
      await server.close();
    }
  });

  it('does not reuse a public session without its valid signed token', async () => {
    handleChatMock.mockResolvedValue({ sessionId: 'fresh-session', messageId: 'message-2', answer: 'Fresh chat' });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'what did I say?', sessionId: 'victim-session', sessionToken: 'wrong-token' })
      });

      expect(response.status).toBe(200);
      expect(handleChatMock).toHaveBeenCalledWith({ message: 'what did I say?', mode: 'public', sessionId: undefined });
    } finally {
      await server.close();
    }
  });

  it('reuses a public session when its signed token is valid', async () => {
    const { createPublicSessionToken } = await import('../security/publicSession.js');
    handleChatMock.mockResolvedValue({ sessionId: 'public-session-2', messageId: 'message-3', answer: 'Continued' });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'and its price?',
          sessionId: 'public-session-2',
          sessionToken: createPublicSessionToken('public-session-2')
        })
      });

      expect(response.status).toBe(200);
      expect(handleChatMock).toHaveBeenCalledWith({
        message: 'and its price?',
        mode: 'public',
        sessionId: 'public-session-2'
      });
    } finally {
      await server.close();
    }
  });

  it('stores website leads with source, Bengali language, original message, status, and normalized intent', async () => {
    let insertParams: unknown[] = [];
    let insertSql = '';
    queryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (/SELECT id\s+FROM leads/i.test(sql)) return { rows: [], rowCount: 0 };
      if (/INSERT INTO leads/i.test(sql)) {
        insertSql = sql;
        insertParams = params;
        return { rows: [{ id: 'lead-web-1' }], rowCount: 1 };
      }
      throw new Error(`Unexpected public route query: ${sql}`);
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Riya Sen',
          phone: '+91 98765 43210',
          city: 'Kolkata',
          interest_category: 'diamond ring',
          message: '\u09A1\u09BE\u09DF\u09AE\u09A8\u09CD\u09A1 \u09B0\u09BF\u0982 \u09A1\u09BF\u099C\u09BE\u0987\u09A8 \u099A\u09BE\u0987',
          source_channel: 'web_widget',
          consent_flag: true
        })
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body).toEqual({ id: 'lead-web-1' });
      expect(insertParams[1]).toBe('9876543210');
      expect(insertParams[9]).toBe(true);
      expect(insertParams[10]).toBe('web_widget');
      expect(insertParams[11]).toBe('bn');
      expect(insertParams[12]).toBe('\u09A1\u09BE\u09DF\u09AE\u09A8\u09CD\u09A1 \u09B0\u09BF\u0982 \u09A1\u09BF\u099C\u09BE\u0987\u09A8 \u099A\u09BE\u0987');
      expect(insertParams[13]).toBe('diamond_enquiry');
      expect(insertParams[14]).toBe('new');
      expect(insertSql).toContain('WHERE NOT EXISTS');
      expect(insertSql).toContain("datetime('now', '-24 hours')");
      expect(insertSql).toContain("COALESCE(lead_status, 'new') <> 'closed'");
      expect(insertSql).toContain('COALESCE(original_message, message');
      expect(auditLogMock).toHaveBeenCalledWith({ action: 'lead.created', resourceType: 'lead', resourceId: 'lead-web-1' });
    } finally {
      await server.close();
    }
  });

  it('ignores spoofed public CRM/channel fields on website lead submissions', async () => {
    let insertParams: unknown[] = [];
    queryMock.mockImplementation(async (sql: string, params: unknown[] = []) => {
      if (/INSERT INTO leads/i.test(sql)) {
        insertParams = params;
        return { rows: [{ id: 'lead-web-safe' }], rowCount: 1 };
      }
      throw new Error(`Unexpected public route query: ${sql}`);
    });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Aman',
          phone: '9876543210',
          city: 'Delhi',
          interest_category: 'diamond ring',
          message: 'diamond ring details',
          source_channel: 'instagram',
          lead_status: 'closed',
          external_thread_id: 'spoof-thread',
          external_message_id: 'spoof-message',
          external_sender_id: 'spoof-sender',
          consent_flag: true
        })
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body).toEqual({ id: 'lead-web-safe' });
      expect(insertParams[10]).toBe('web_widget');
      expect(insertParams[14]).toBe('new');
      expect(insertParams[15]).toBeNull();
      expect(insertParams[16]).toBeNull();
      expect(insertParams[17]).toBeNull();
    } finally {
      await server.close();
    }
  });

  it('returns an existing lead instead of inserting a duplicate website lead', async () => {
    queryMock
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ id: 'lead-existing' }], rowCount: 1 });
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Aman',
          phone: '9876543210',
          interest_category: 'callback',
          message: 'callback please',
          source_channel: 'web_widget',
          consent_flag: true
        })
      });
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual({ id: 'lead-existing', duplicate: true });
      expect(queryMock).toHaveBeenCalledTimes(2);
      expect(String(queryMock.mock.calls[0]?.[0])).toContain('WHERE NOT EXISTS');
      expect(String(queryMock.mock.calls[1]?.[0])).toContain("datetime('now', '-24 hours')");
      expect(auditLogMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it('rejects invalid website lead phone numbers before saving', async () => {
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Aman',
          phone: '1234567',
          interest_category: 'callback',
          source_channel: 'web_widget',
          consent_flag: true
        })
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.code).toBe('INVALID_LEAD_PHONE');
      expect(queryMock).not.toHaveBeenCalled();
      expect(auditLogMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it.each([
    ['false', false],
    ['missing', undefined]
  ])('rejects website leads when contact consent is %s', async (_label, consentFlag) => {
    const server = await testServer();
    try {
      const response = await fetch(`${server.url}/api/public/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Aman',
          phone: '9876543210',
          interest_category: 'callback',
          ...(consentFlag === undefined ? {} : { consent_flag: consentFlag })
        })
      });
      const body = await response.json();

      expect(response.status).toBe(400);
      expect(body.code).toBe('LEAD_CONSENT_REQUIRED');
      expect(queryMock).not.toHaveBeenCalled();
      expect(auditLogMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });
});
