import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { handleChat, publicResponse } from '../services/chatService.js';
import { auditLog } from '../services/auditService.js';
import { config } from '../config.js';
import { getCustomerLanguageProfile } from '../services/languageService.js';
import { deriveNormalizedLeadIntent, normalizeLeadPhone } from '../services/leadMetadataService.js';
import { AppError } from '../utils/errors.js';
import { createPublicSessionToken, verifyPublicSessionToken } from '../security/publicSession.js';
import { getSunaarLiveGoldRate } from '../services/liveGoldRateService.js';
import { defaultSiteStores } from '../services/siteContentDefaults.js';
import { getPublishedSiteSnapshot } from '../services/siteContentService.js';
import { getSiteMediaFile } from '../services/siteMediaService.js';

const router = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().min(1).max(200).optional(),
  sessionToken: z.string().min(1).max(200).optional()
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
    const sessionId = input.sessionId && verifyPublicSessionToken(input.sessionId, input.sessionToken)
      ? input.sessionId
      : undefined;
    const answer = await handleChat({ message: input.message, mode: 'public', sessionId });
    res.json({
      ...publicResponse(answer),
      sessionToken: createPublicSessionToken(answer.sessionId)
    });
  })
);

router.post(
  '/leads',
  asyncHandler(async (req, res) => {
    const input = leadSchema.parse(req.body);
    if (!input.consent_flag) {
      throw new AppError(400, 'Please confirm that Sunaar may contact you about this request.', 'LEAD_CONSENT_REQUIRED');
    }
    const phone = normalizeLeadPhone(input.phone);
    if (!phone) {
      throw new AppError(400, 'Please share a valid 10-digit contact number.', 'INVALID_LEAD_PHONE');
    }
    const languageProfile = getCustomerLanguageProfile(
      [input.message, input.interest_category, input.city].filter(Boolean).join('\n')
    );
    const normalizedIntent = deriveNormalizedLeadIntent({
      message: input.message,
      interestCategory: input.interest_category,
      sourcePage: input.source_page,
      sourceChannel: 'web_widget'
    });
    const result = await query<{ id: string }>(
      `INSERT INTO leads(
         name, phone, city, interest_category, budget_range, preferred_visit_date, preferred_showroom,
         message, source_page, consent_flag, source_channel, language, original_message, normalized_intent, lead_status,
         external_thread_id, external_message_id, external_sender_id
        )
        SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
        WHERE NOT EXISTS (
          SELECT 1
          FROM leads
          WHERE phone = $2
            AND COALESCE(source_channel, 'web_widget') = $11
            AND COALESCE(normalized_intent, '') = $14
            AND COALESCE(lead_status, 'new') <> 'closed'
            AND datetime(created_at) >= datetime('now', '-24 hours')
            AND lower(trim(name)) = lower(trim($1))
            AND lower(trim(COALESCE(city, ''))) = lower(trim(COALESCE($3, '')))
            AND lower(trim(COALESCE(interest_category, ''))) = lower(trim(COALESCE($4, '')))
            AND lower(trim(COALESCE(budget_range, ''))) = lower(trim(COALESCE($5, '')))
            AND COALESCE(preferred_visit_date, '') = COALESCE($6, '')
            AND lower(trim(COALESCE(preferred_showroom, ''))) = lower(trim(COALESCE($7, '')))
            AND lower(trim(COALESCE(original_message, message, ''))) = lower(trim(COALESCE($13, '')))
            AND lower(trim(COALESCE(source_page, ''))) = lower(trim(COALESCE($9, '')))
        )
        RETURNING id`,
      [
        input.name,
        phone,
        input.city ?? null,
        input.interest_category ?? null,
        input.budget_range ?? null,
        input.preferred_visit_date ?? null,
        input.preferred_showroom ?? null,
        input.message ?? null,
        input.source_page ?? null,
        input.consent_flag,
        'web_widget',
        languageProfile.detectedLanguage,
        input.message ?? null,
        normalizedIntent,
        'new',
        null,
        null,
        null
      ]
    );
    if (!result.rows[0]) {
      const existing = await query<{ id: string }>(
        `SELECT id
         FROM leads
         WHERE phone = $1
           AND COALESCE(source_channel, 'web_widget') = $2
           AND COALESCE(normalized_intent, '') = $3
           AND COALESCE(lead_status, 'new') <> 'closed'
           AND datetime(created_at) >= datetime('now', '-24 hours')
           AND lower(trim(name)) = lower(trim($4))
           AND lower(trim(COALESCE(city, ''))) = lower(trim(COALESCE($5, '')))
           AND lower(trim(COALESCE(interest_category, ''))) = lower(trim(COALESCE($6, '')))
           AND lower(trim(COALESCE(budget_range, ''))) = lower(trim(COALESCE($7, '')))
           AND COALESCE(preferred_visit_date, '') = COALESCE($8, '')
           AND lower(trim(COALESCE(preferred_showroom, ''))) = lower(trim(COALESCE($9, '')))
           AND lower(trim(COALESCE(original_message, message, ''))) = lower(trim(COALESCE($10, '')))
           AND lower(trim(COALESCE(source_page, ''))) = lower(trim(COALESCE($11, '')))
         ORDER BY created_at DESC
         LIMIT 1`,
        [
          phone,
          'web_widget',
          normalizedIntent,
          input.name,
          input.city ?? null,
          input.interest_category ?? null,
          input.budget_range ?? null,
          input.preferred_visit_date ?? null,
          input.preferred_showroom ?? null,
          input.message ?? null,
          input.source_page ?? null
        ]
      );
      if (!existing.rows[0]) throw new Error('Lead dedupe insert returned no lead');
      res.status(200).json({ id: existing.rows[0].id, duplicate: true });
      return;
    }
    await auditLog({ action: 'lead.created', resourceType: 'lead', resourceId: result.rows[0].id });
    res.status(201).json({ id: result.rows[0].id });
  })
);

router.get(
  '/site-media/:id/:variant',
  asyncHandler(async (req, res) => {
    const media = await getSiteMediaFile(req.params.id, req.params.variant, true);
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(media.absolutePath);
  })
);

router.get(
  '/site-content',
  asyncHandler(async (_req, res) => {
    const snapshot = await getPublishedSiteSnapshot().catch(() => null);
    res.setHeader('Cache-Control', 'no-cache, max-age=0, must-revalidate');
    res.json({ snapshot });
  })
);

router.get(
  '/site-context',
  asyncHandler(async (_req, res) => {
    const [liveRate, publishedSite] = await Promise.all([
      getSunaarLiveGoldRate().catch(() => null),
      getPublishedSiteSnapshot().catch(() => null)
    ]);
    const rateIsPubliclyUsable = Boolean(
      liveRate &&
        !liveRate.stale &&
        !liveRate.valueSanityFail &&
        typeof liveRate.rate22ktPerGram === 'number' &&
        Number.isFinite(liveRate.rate22ktPerGram)
    );

    res.setHeader('Cache-Control', 'no-store');
    const publishedStores = publishedSite?.stores
      .filter((store) => store.isVisible !== false)
      .sort((left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0))
      .map((store) => ({
        id: store.key,
        name: store.name,
        city: store.city,
        address: store.address,
        phone: store.phone,
        timing: store.timing,
        pincode: store.pincode ?? null,
        email: store.email ?? null,
        directionsUrl: store.directionsUrl ?? null,
        latitude: store.latitude ?? null,
        longitude: store.longitude ?? null
      }));
    const publishedBrand = publishedSite?.businessFacts['brand.name']?.text;
    const publishedWhatsapp = publishedSite?.businessFacts['contact.whatsapp']?.url;
    res.json({
      brandName: typeof publishedBrand === 'string' && publishedBrand.trim() ? publishedBrand : 'Sunaar The Jeweller',
      whatsappUrl: typeof publishedWhatsapp === 'string' && publishedWhatsapp.trim()
        ? publishedWhatsapp
        : config.WHATSAPP_HANDOFF_URL,
      goldRate:
        rateIsPubliclyUsable && liveRate?.rate22ktPerGram
          ? {
              rate22ktPerGram: liveRate.rate22ktPerGram,
              rate22ktPer10g: Math.round(liveRate.rate22ktPerGram * 10),
              ratesPer10g: liveRate.ratesPer10g ?? {
                '22kt': Math.round(liveRate.rate22ktPerGram * 10)
              },
              displayText: liveRate.text,
              fetchedAt: liveRate.fetchedAt,
              sourceType: liveRate.sourceType ?? 'official_website'
            }
          : null,
      showrooms: publishedStores?.length
        ? publishedStores
        : defaultSiteStores.map((showroom) => ({
            id: showroom.key,
            name: showroom.name,
            city: showroom.city,
            address: showroom.address,
            phone: showroom.phone,
            timing: showroom.timing,
            pincode: showroom.pincode ?? null,
            email: showroom.email ?? null,
            directionsUrl: showroom.directionsUrl ?? null,
            latitude: showroom.latitude ?? null,
            longitude: showroom.longitude ?? null
          }))
    });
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
