import { describe, expect, it } from 'vitest';
import {
  detectInputLanguage,
  detectTemplateLanguage,
  getLanguageConfig,
  normalizeMultilingualInput,
  resolveResponseLanguage,
  type ScriptFamily,
  type SupportedLanguageCode
} from '../services/languageService.js';

describe('multilingual language architecture', () => {
  it.each([
    ['today gold rate', 'en', 'latin', 'en', 'english'],
    ['sona ka rate kya hai', 'hinglish', 'latin', 'hinglish', 'hinglish'],
    ['\u0938\u094b\u0928\u0947 \u0915\u093e \u0930\u0947\u091f \u0915\u094d\u092f\u093e \u0939\u0948', 'hi', 'devanagari', 'hi', 'hindi'],
    ['\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', 'pa', 'gurmukhi', 'en', 'english'],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', 'gu', 'gujarati', 'en', 'english'],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', 'bn', 'bengali', 'en', 'english'],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', 'ta', 'tamil', 'en', 'english'],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', 'te', 'telugu', 'en', 'english'],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', 'kn', 'kannada', 'en', 'english'],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', 'ml', 'malayalam', 'en', 'english'],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', 'ur', 'arabic', 'en', 'english']
  ])(
    'detects input "%s" as %s and resolves safe template language',
    (text, language, script, responseLanguage, templateLanguage) => {
      const detection = detectInputLanguage(text);

      expect(detection.language).toBe(language as SupportedLanguageCode);
      expect(detection.script).toBe(script as ScriptFamily);
      expect(resolveResponseLanguage(detection)).toBe(responseLanguage);
      expect(detectTemplateLanguage(text)).toBe(templateLanguage);
    }
  );

  it('keeps future language configs explicit and disabled until templates exist', () => {
    expect(getLanguageConfig('en')).toMatchObject({ enabled: true, fallbackLanguage: 'en', direction: 'ltr' });
    expect(getLanguageConfig('hi')).toMatchObject({ enabled: true, fallbackLanguage: 'hi', direction: 'ltr' });
    expect(getLanguageConfig('pa')).toMatchObject({ enabled: false, fallbackLanguage: 'en', direction: 'ltr' });
    expect(getLanguageConfig('ur')).toMatchObject({ enabled: false, fallbackLanguage: 'en', direction: 'rtl' });
  });

  it.each([
    ['\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', ['gold', 'rate']],
    ['\u0A1A\u0A3E\u0A02\u0A26\u0A40', ['silver', 'chandi']],
    ['\u0A2A\u0A47\u0A2E\u0A48\u0A02\u0A1F \u0A2F\u0A42\u0A2A\u0A40\u0A06\u0A08', ['payment', 'upi']],
    ['\u0A2E\u0A41\u0A30\u0A70\u0A2E\u0A24', ['repair']],
    ['\u0A36\u0A3F\u0A15\u0A3E\u0A07\u0A24', ['complaint']],
    ['\u0A15\u0A38\u0A1F\u0A2E \u0A21\u0A3F\u0A1C\u0A3C\u0A3E\u0A08\u0A28', ['custom', 'design']],
    ['\u0A15\u0A32\u0A48\u0A15\u0A36\u0A28', ['collection']],
    ['\u0AB8\u0ACB\u0AA8\u0ABE \u0AA8\u0ACB \u0AAD\u0ABE\u0AB5', ['gold', 'rate']],
    ['\u0A9A\u0ABE\u0A82\u0AA6\u0AC0', ['silver', 'chandi']],
    ['\u0AAA\u0AC7\u0AAE\u0AC7\u0AA8\u0ACD\u0A9F', ['payment']],
    ['\u0AAE\u0AB0\u0ABE\u0AAE\u0AA4', ['repair']],
    ['\u0AAB\u0AB0\u0ABF\u0AAF\u0ABE\u0AA6', ['complaint']],
    ['\u0A95\u0AB8\u0ACD\u0A9F\u0AAE \u0AA1\u0ABF\u0A9D\u0ABE\u0A87\u0AA8', ['custom', 'design']],
    ['\u0A95\u0AB2\u0AC7\u0A95\u0ACD\u0AB6\u0AA8', ['collection']],
    ['\u09B8\u09CB\u09A8\u09BE\u09B0 \u09A6\u09BE\u09AE', ['gold', 'rate']],
    ['\u09B0\u09C2\u09AA\u09BE', ['silver', 'chandi']],
    ['\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F', ['payment']],
    ['\u09AE\u09C7\u09B0\u09BE\u09AE\u09A4', ['repair']],
    ['\u0985\u09AD\u09BF\u09AF\u09CB\u0997', ['complaint']],
    ['\u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8', ['custom', 'design']],
    ['\u0995\u09B2\u09C7\u0995\u09B6\u09A8', ['collection']],
    ['\u0BA4\u0B99\u0BCD\u0B95\u0BAE\u0BCD \u0BB5\u0BBF\u0BB2\u0BC8', ['gold', 'rate']],
    ['\u0BB5\u0BC6\u0BB3\u0BCD\u0BB3\u0BBF', ['silver', 'chandi']],
    ['\u0BAA\u0BC7\u0BAE\u0BC6\u0BA3\u0BCD\u0B9F\u0BCD', ['payment']],
    ['\u0BAA\u0BB4\u0BC1\u0BA4\u0BC1', ['repair']],
    ['\u0BAA\u0BC1\u0B95\u0BBE\u0BB0\u0BCD', ['complaint']],
    ['\u0B95\u0BB8\u0BCD\u0B9F\u0BAE\u0BCD \u0B9F\u0BBF\u0B9A\u0BC8\u0BA9\u0BCD', ['custom', 'design']],
    ['\u0B95\u0BB2\u0BC6\u0B95\u0BCD\u0BB7\u0BA9\u0BCD', ['collection']],
    ['\u0C2C\u0C02\u0C17\u0C3E\u0C30\u0C02 \u0C27\u0C30', ['gold', 'rate']],
    ['\u0C35\u0C46\u0C02\u0C21\u0C3F', ['silver', 'chandi']],
    ['\u0C2A\u0C47\u0C2E\u0C46\u0C02\u0C1F\u0C4D', ['payment']],
    ['\u0C2E\u0C30\u0C2E\u0C4D\u0C2E\u0C24\u0C4D\u0C24\u0C41', ['repair']],
    ['\u0C2B\u0C3F\u0C30\u0C4D\u0C2F\u0C3E\u0C26\u0C41', ['complaint']],
    ['\u0C15\u0C38\u0C4D\u0C1F\u0C2E\u0C4D \u0C21\u0C3F\u0C1C\u0C48\u0C28\u0C4D', ['custom', 'design']],
    ['\u0C15\u0C32\u0C46\u0C15\u0C4D\u0C37\u0C28\u0C4D', ['collection']],
    ['\u0C9A\u0CBF\u0CA8\u0CCD\u0CA8\u0CA6 \u0CAC\u0CC6\u0CB2\u0CC6', ['gold', 'rate']],
    ['\u0CAC\u0CC6\u0CB3\u0CCD\u0CB3\u0CBF', ['silver', 'chandi']],
    ['\u0CAA\u0CC7\u0CAE\u0CC6\u0C82\u0C9F\u0CCD', ['payment']],
    ['\u0CA6\u0CC1\u0CB0\u0CB8\u0CCD\u0CA4\u0CBF', ['repair']],
    ['\u0CA6\u0CC2\u0CB0\u0CC1', ['complaint']],
    ['\u0C95\u0CB8\u0CCD\u0C9F\u0CAE\u0CCD \u0CA1\u0CBF\u0CB8\u0CC8\u0CA8\u0CCD', ['custom', 'design']],
    ['\u0C95\u0CB2\u0CC6\u0C95\u0CCD\u0CB7\u0CA8\u0CCD', ['collection']],
    ['\u0D38\u0D4D\u0D35\u0D7C\u0D23\u0D4D\u0D23 \u0D35\u0D3F\u0D32', ['gold', 'rate']],
    ['\u0D35\u0D46\u0D33\u0D4D\u0D33\u0D3F', ['silver', 'chandi']],
    ['\u0D2A\u0D47\u0D2F\u0D4D\u0D2E\u0D46\u0D28\u0D4D\u0D31\u0D4D', ['payment']],
    ['\u0D05\u0D31\u0D4D\u0D31\u0D15\u0D41\u0D31\u0D4D\u0D31\u0D2A\u0D4D\u0D2A\u0D23\u0D3F', ['repair']],
    ['\u0D2A\u0D30\u0D3E\u0D24\u0D3F', ['complaint']],
    ['\u0D15\u0D38\u0D4D\u0D31\u0D4D\u0D31\u0D02 \u0D21\u0D3F\u0D38\u0D48\u0D7B', ['custom', 'design']],
    ['\u0D15\u0D33\u0D15\u0D4D\u0D37\u0D7B', ['collection']],
    ['\u0633\u0648\u0646\u0627 \u06A9\u06CC \u0642\u06CC\u0645\u062A', ['gold', 'rate']],
    ['\u0686\u0627\u0646\u062F\u06CC', ['silver', 'chandi']],
    ['\u067E\u06CC\u0645\u0646\u0679', ['payment']],
    ['\u0645\u0631\u0645\u062A', ['repair']],
    ['\u0634\u06A9\u0627\u06CC\u062A', ['complaint']],
    ['\u06A9\u0633\u0679\u0645 \u0688\u06CC\u0632\u0627\u0626\u0646', ['custom', 'design']],
    ['\u06A9\u0644\u06CC\u06A9\u0634\u0646', ['collection']],
    ['\u0AB6\u0ACB\u0AB0\u0AC2\u0AAE \u0AAB\u0ACB\u0AA8 \u0AA8\u0A82\u0AAC\u0AB0', ['showroom', 'phone', 'number']]
  ])('normalizes multilingual public jewellery terms into router tokens', (text, expectedTokens) => {
    const normalized = normalizeMultilingualInput(text).toLowerCase();

    for (const token of expectedTokens) expect(normalized).toContain(token);
  });
});
