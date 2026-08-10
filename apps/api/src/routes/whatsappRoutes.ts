import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/errors.js';
import { handleWhatsAppWebhookPayload, verifyWhatsAppSignature } from '../services/whatsappWebhookService.js';

const router = Router();

router.get(
  '/webhook',
  asyncHandler(async (req, res) => {
    const mode = String(req.query['hub.mode'] ?? '');
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');
    if (mode === 'subscribe' && config.WHATSAPP_VERIFY_TOKEN && token === config.WHATSAPP_VERIFY_TOKEN) {
      res.status(200).send(challenge);
      return;
    }
    throw new AppError(403, 'WhatsApp webhook verification failed.', 'WHATSAPP_VERIFY_FAILED');
  })
);

router.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    const rawBody = typeof (req as any).rawBody === 'string' ? (req as any).rawBody : JSON.stringify(req.body ?? {});
    const signatureVerified = verifyWhatsAppSignature(rawBody, req.header('x-hub-signature-256') ?? undefined);
    const result = await handleWhatsAppWebhookPayload(req.body, {
      providerEvidence: {
        provenance: req.header('x-sunaar-e2e-probe') === 'synthetic' ? 'synthetic_probe' : 'provider_webhook',
        signatureVerified: signatureVerified === true && Boolean(config.WHATSAPP_APP_SECRET),
        payloadSha256: crypto.createHash('sha256').update(rawBody).digest('hex')
      }
    });
    res.status(200).json(result);
  })
);

export default router;
