import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { handleChat, publicResponse } from '../services/chatService.js';
import { auditLog } from '../services/auditService.js';
import { config } from '../config.js';

const router = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().min(1).optional()
});

const leadSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(7).max(30),
  city: z.string().max(80).optional(),
  interest_category: z.string().max(120).optional(),
  budget_range: z.string().max(80).optional(),
  preferred_visit_date: z.string().optional(),
  preferred_showroom: z.string().max(120).optional(),
  message: z.string().max(2000).optional(),
  source_page: z.string().max(500).optional(),
  consent_flag: z.boolean().default(false)
});

router.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const input = chatSchema.parse(req.body);
    const answer = await handleChat({ message: input.message, mode: 'public', sessionId: input.sessionId });
    res.json(publicResponse(answer));
  })
);

router.post(
  '/leads',
  asyncHandler(async (req, res) => {
    const input = leadSchema.parse(req.body);
    const result = await query<{ id: string }>(
      `INSERT INTO leads(name, phone, city, interest_category, budget_range, preferred_visit_date, preferred_showroom, message, source_page, consent_flag)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING id`,
      [
        input.name,
        input.phone,
        input.city ?? null,
        input.interest_category ?? null,
        input.budget_range ?? null,
        input.preferred_visit_date ?? null,
        input.preferred_showroom ?? null,
        input.message ?? null,
        input.source_page ?? null,
        input.consent_flag
      ]
    );
    await auditLog({ action: 'lead.created', resourceType: 'lead', resourceId: result.rows[0].id });
    res.status(201).json({ id: result.rows[0].id });
  })
);

router.get(
  '/bot-settings',
  asyncHandler(async (_req, res) => {
    const result = await query<{ value: Record<string, unknown> }>('SELECT value FROM bot_settings WHERE key = $1', [
      'public_widget'
    ]);
    const value = typeof result.rows[0]?.value === 'string' ? JSON.parse(result.rows[0].value) : (result.rows[0]?.value ?? {});
    res.json({
      ...value,
      whatsappUrl: config.WHATSAPP_HANDOFF_URL
    });
  })
);

export default router;
