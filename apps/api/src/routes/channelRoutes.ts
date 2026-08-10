import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { handleSimulatedChannelMessage } from '../services/channelIngressService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/errors.js';

const router = Router();

const simulatedMessageSchema = z.object({
  source_channel: z.enum(['whatsapp', 'facebook', 'instagram']),
  text: z.string().trim().min(1).max(2000),
  external_thread_id: z.string().trim().min(1).max(300),
  external_message_id: z.string().trim().max(300).optional(),
  external_sender_id: z.string().trim().max(300).optional(),
  raw_payload: z.unknown().optional()
});

router.use((_, __, next) => {
  if (
    config.NODE_ENV === 'production' ||
    process.env.SUNAAR_ENABLE_SIMULATED_CHANNELS !== '1'
  ) {
    next(new AppError(404, 'Simulated channel routes are disabled.', 'NOT_FOUND'));
    return;
  }
  next();
});

router.post(
  '/messages',
  asyncHandler(async (req, res) => {
    const input = simulatedMessageSchema.parse(req.body);
    const result = await handleSimulatedChannelMessage(input);
    res.status(202).json(result);
  })
);

export default router;
