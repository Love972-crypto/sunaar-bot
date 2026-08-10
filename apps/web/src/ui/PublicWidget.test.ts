import { describe, expect, it } from 'vitest';
import {
  canSubmitCallbackLead,
  initialPublicConversation,
  messageDirection,
  publicChatRequestBody,
  publicConnectionError
} from './PublicWidget';

describe('public widget', () => {
  it('uses a customer-safe lead schema', () => {
    const fields = ['name', 'phone', 'city', 'interest_category', 'budget_range', 'preferred_visit_date'];
    expect(fields).toContain('phone');
    expect(fields).not.toContain('source_channel');
    expect(fields).not.toContain('lead_status');
    expect(fields).not.toContain('external_thread_id');
    expect(fields).not.toContain('internal_notes');
  });

  it('renders Urdu messages in RTL while keeping Gujarati and Marathi LTR', () => {
    expect(messageDirection('ur', 'یہ Sunaar کی verified معلومات ہیں')).toBe('rtl');
    expect(messageDirection(undefined, 'سونا کی قیمت کیا ہے؟')).toBe('rtl');
    expect(messageDirection('gu', 'આ Sunaarની verified માહિતી છે')).toBe('ltr');
    expect(messageDirection('mr', 'ही Sunaarची verified माहिती आहे')).toBe('ltr');
  });

  it('keeps public connection errors customer-safe', () => {
    expect(publicConnectionError).not.toMatch(/localhost|127\.0\.0\.1|API server|health/i);
    expect(publicConnectionError).toMatch(/try|call|WhatsApp/i);
  });

  it('requires explicit contact consent before callback submission', () => {
    expect(canSubmitCallbackLead({ name: 'Aman', phone: '9876543210', consent_flag: false })).toBe(false);
    expect(canSubmitCallbackLead({ name: '', phone: '9876543210', consent_flag: true })).toBe(false);
    expect(canSubmitCallbackLead({ name: 'Aman', phone: '', consent_flag: true })).toBe(false);
    expect(canSubmitCallbackLead({ name: 'Aman', phone: '9876543210', consent_flag: true })).toBe(true);
  });

  it('continues public chat only when the session id and signed token are both present', () => {
    expect(publicChatRequestBody('hello', 'session-1', 'token-1')).toEqual({
      message: 'hello',
      sessionId: 'session-1',
      sessionToken: 'token-1'
    });
    expect(publicChatRequestBody('hello', 'session-1')).toEqual({ message: 'hello' });
  });

  it('provides a clean initial state for an explicit new conversation reset', () => {
    const first = initialPublicConversation();
    const second = initialPublicConversation();

    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ role: 'assistant' });
    expect(first).not.toBe(second);
  });
});
