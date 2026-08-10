import crypto from 'node:crypto';
import { config } from '../config.js';

const PUBLIC_SESSION_TOKEN_CONTEXT = 'sunaar-public-chat-v1:';

export function createPublicSessionToken(sessionId: string) {
  return crypto
    .createHmac('sha256', config.JWT_SECRET)
    .update(`${PUBLIC_SESSION_TOKEN_CONTEXT}${sessionId}`)
    .digest('base64url');
}

export function verifyPublicSessionToken(sessionId: string, token: string | undefined) {
  if (!token) return false;
  const expected = Buffer.from(createPublicSessionToken(sessionId));
  const provided = Buffer.from(token);
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
}
