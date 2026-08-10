import { describe, expect, it } from 'vitest';
import { EXTENDED_NATIVE_ANSWER_COPY } from '../services/nativeAnswerCopyExtended.js';
import { NATIVE_GST_COPY } from '../services/nativeAnswerGstCopy.js';
import { NATIVE_NOT_SOLD_COPY } from '../services/nativeAnswerNotSoldCopy.js';
import { NORTH_WEST_NATIVE_ANSWER_COPY } from '../services/nativeAnswerCopyNorthWest.js';
import { SOUTH_NATIVE_ANSWER_COPY } from '../services/nativeAnswerCopySouth.js';
import type {
  NativeAnswerCopyPack,
  NativeAnswerLanguage
} from '../services/nativeAnswerCopyTypes.js';

const packs: Record<NativeAnswerLanguage, NativeAnswerCopyPack> = {
  ...NORTH_WEST_NATIVE_ANSWER_COPY,
  ...SOUTH_NATIVE_ANSWER_COPY,
  ...EXTENDED_NATIVE_ANSWER_COPY
};

const scripts: Record<NativeAnswerLanguage, RegExp> = {
  hi: /[\u0900-\u097f]/u,
  gu: /[\u0a80-\u0aff]/u,
  mr: /[\u0900-\u097f]/u,
  bn: /[\u0980-\u09ff]/u,
  as: /[\u0980-\u09ff]/u,
  or: /[\u0b00-\u0b7f]/u,
  ne: /[\u0900-\u097f]/u,
  mai: /[\u0900-\u097f]/u,
  ks: /[\u0600-\u06ff]/u,
  sd: /[\u0600-\u06ff]/u,
  mni: /[\uabc0-\uabff]/u,
  sat: /[\u1c50-\u1c7f]/u,
  brx: /[\u0900-\u097f]/u,
  doi: /[\u0900-\u097f]/u,
  kok: /[\u0900-\u097f]/u,
  sa: /[\u0900-\u097f]/u,
  ta: /[\u0b80-\u0bff]/u,
  te: /[\u0c00-\u0c7f]/u,
  kn: /[\u0c80-\u0cff]/u,
  ml: /[\u0d00-\u0d7f]/u,
  ur: /[\u0600-\u06ff]/u
};

describe('native answer copy packs', () => {
  it.each(Object.entries(packs))(
    '%s contains substantive native copy without baked mutable facts',
    (language, pack) => {
      const script = scripts[language as NativeAnswerLanguage];
      const topicValues = Object.values(pack.topics);

      expect(topicValues).toHaveLength(16);
      expect(new Set(topicValues).size).toBe(16);
      for (const copy of topicValues) {
        const letters = [...copy].filter((character) => /\p{L}/u.test(character));
        const nativeLetters = letters.filter((character) => script.test(character));
        expect(copy.length).toBeGreaterThanOrEqual(50);
        expect(nativeLetters.length / Math.max(letters.length, 1)).toBeGreaterThanOrEqual(0.45);
        expect(copy).not.toMatch(/\+91|(?:Rs\.|\u20b9)\s*\d|\ufffd|QA anchors|policy facts same|undefined|NaN|\{\{|%s/iu);
      }
    }
  );

  it.each(Object.entries(NATIVE_GST_COPY))(
    '%s has a substantive native public GST answer',
    (language, copy) => {
      const script = scripts[language as NativeAnswerLanguage];
      const letters = [...copy].filter((character) => /\p{L}/u.test(character));
      const nativeLetters = letters.filter((character) => script.test(character));

      expect(copy).toContain('3% GST');
      expect(nativeLetters.length / Math.max(letters.length, 1)).toBeGreaterThanOrEqual(0.45);
      expect(copy).not.toMatch(/\+91|(?:Rs\.|\u20b9)\s*\d|\ufffd|style:|policy facts same/iu);
    }
  );

  it.each(Object.entries(NATIVE_NOT_SOLD_COPY))(
    '%s has a substantive native not-sold answer',
    (language, copy) => {
      const script = scripts[language as NativeAnswerLanguage];
      const letters = [...copy].filter((character) => /\p{L}/u.test(character));
      const nativeLetters = letters.filter((character) => script.test(character));

      expect(copy).toMatch(/(?:gold|\u0938\u094b\u0928\u0947)[\s\S]*diamond/iu);
      expect(copy).toMatch(/silver[\s\S]*platinum[\s\S]*white gold/iu);
      expect(nativeLetters.length / Math.max(letters.length, 1)).toBeGreaterThanOrEqual(0.45);
      expect(copy).not.toMatch(/\+91|(?:Rs\.|\u20b9)\s*\d|\ufffd|style:|policy facts same/iu);
    }
  );
});
