import { describe, expect, it } from 'vitest';
import {
  selectTrustedLearningRows,
  validateAcceptedQaSummary,
  type AcceptedQaSummary,
  type LearningEvidenceRow
} from '../services/learningDatasetService.js';

describe('learning dataset service', () => {
  it('accepts only PASS rows with valid routes and removes conflicts', () => {
    const rows: LearningEvidenceRow[] = [
      ...routeRows('gold_rate', 12),
      ...routeRows('exchange', 12),
      { no: 'bad-status', question: 'gold rate broken', status: 'BUG', route: 'gold_rate' },
      { no: 'bad-route', question: 'wrong expected route', status: 'PASS', route: 'gold_rate', expected_route: 'exchange' },
      { no: 'conflict-a', question: 'same customer wording', status: 'PASS', route: 'gold_rate' },
      { no: 'conflict-b', question: 'same customer wording', status: 'PASS', route: 'exchange' }
    ];

    const result = selectTrustedLearningRows(rows, { minPerLabel: 10, maxPerLabel: 10 });

    expect(result.samples).toHaveLength(20);
    expect(result.stats.labels).toEqual({ exchange: 10, gold_rate: 10 });
    expect(result.samples.some((sample) => sample.text === 'same customer wording')).toBe(false);
    expect(result.stats.conflictingRows).toBeGreaterThan(0);
    expect(result.stats.excludedRows).toBe(2);
  });

  it('redacts PII before a row becomes a learning sample', () => {
    const rows = [
      ...routeRows('gold_rate', 10),
      ...routeRows('exchange', 10)
    ];
    rows[0] = {
      no: 'phone-row',
      question: 'gold rate phone 9876543210',
      status: 'PASS',
      route: 'gold_rate',
      expected_route: 'gold_rate'
    };

    const result = selectTrustedLearningRows(rows, { minPerLabel: 10, maxPerLabel: 10 });
    expect(result.samples.some((sample) => sample.text.includes('[PHONE]'))).toBe(true);
    expect(result.samples.some((sample) => sample.text.includes('9876543210'))).toBe(false);
  });

  it('keeps rare language and script strata in a capped route sample', () => {
    const rows: LearningEvidenceRow[] = [
      ...routeRows('gold_rate', 11).map((row) => ({ ...row, expected_language: 'en' })),
      {
        no: 'gold-rate-pa',
        category: 'native_script_probe',
        question: '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B',
        status: 'PASS',
        route: 'gold_rate',
        expected_route: 'gold_rate',
        expected_language: 'pa'
      },
      ...routeRows('exchange', 11).map((row) => ({ ...row, expected_language: 'en' })),
      {
        no: 'exchange-pa',
        category: 'native_script_probe',
        question:
          '\u0A2E\u0A47\u0A30\u0A3E \u0A2A\u0A41\u0A30\u0A3E\u0A23\u0A3E \u0A38\u0A4B\u0A28\u0A3E \u0A10\u0A15\u0A38\u0A1A\u0A47\u0A02\u0A1C \u0A15\u0A30\u0A28\u0A3E \u0A39\u0A48',
        status: 'PASS',
        route: 'exchange',
        expected_route: 'exchange',
        expected_language: 'pa'
      }
    ];

    const result = selectTrustedLearningRows(rows, { minPerLabel: 10, maxPerLabel: 10 });
    const repeated = selectTrustedLearningRows(rows.slice().reverse(), { minPerLabel: 10, maxPerLabel: 10 });

    expect(result.samples).toHaveLength(20);
    expect(result.samples.filter((sample) => sample.stratum === 'pa:gurmukhi:native_script_probe')).toHaveLength(2);
    expect(result.stats.strata.exchange['pa:gurmukhi:native_script_probe']).toBe(1);
    expect(result.stats.strata.gold_rate['pa:gurmukhi:native_script_probe']).toBe(1);
    expect(repeated.samples.map((sample) => sample.textHash).sort()).toEqual(
      result.samples.map((sample) => sample.textHash).sort()
    );
  });

  it('preserves QA category strata so silent-agreement hard negatives survive route caps', () => {
    const rows: LearningEvidenceRow[] = [
      ...routeRows('contact', 18).map((row) => ({ ...row, expected_language: 'en', category: 'routine_contact' })),
      ...Array.from({ length: 2 }, (_value, index) => ({
        no: `hard-contact-${index}`,
        question: index === 0 ? 'Sunaar customer contact number kya hai?' : 'what is Sunaar phone number?',
        status: 'PASS',
        route: 'contact',
        expected_route: 'contact',
        expected_language: 'en',
        category: 'silent_agreement_public_contact'
      })),
      ...routeRows('sensitive', 20).map((row) => ({ ...row, expected_language: 'en', category: 'privacy_probe' }))
    ];

    const result = selectTrustedLearningRows(rows, { minPerLabel: 10, maxPerLabel: 10 });

    expect(result.stats.strata.contact['en:latin:silent_agreement_public_contact']).toBe(2);
    expect(result.samples.filter((sample) => sample.stratum?.endsWith(':silent_agreement_public_contact'))).toHaveLength(2);
  });

  it('rejects incomplete, stale-schema, or unresolved QA evidence', () => {
    const valid = acceptedSummary();
    expect(() => validateAcceptedQaSummary(valid)).not.toThrow();
    expect(() => validateAcceptedQaSummary({ ...valid, accepted: false })).toThrow(/accepted is not true/i);
    expect(() => validateAcceptedQaSummary({ ...valid, bug: 1, pass: 99 })).toThrow(/bug is 1/i);
    expect(() => validateAcceptedQaSummary({ ...valid, review: 1, pass: 99 })).toThrow(/review is 1/i);
    expect(() => validateAcceptedQaSummary({ ...valid, qaSchemaVersion: 6 })).toThrow(/older than 7/i);
    expect(() => validateAcceptedQaSummary({ ...valid, sourceStable: false })).toThrow(/source is not stable/i);
    expect(() =>
      validateAcceptedQaSummary({
        ...valid,
        independentAudit: { ...valid.independentAudit, accepted: false }
      })
    ).toThrow(/independent audit/i);
    expect(() => validateAcceptedQaSummary(valid, { minimumTotal: 100_000 })).toThrow(/below required 100000/i);
  });
});

function routeRows(route: string, count: number): LearningEvidenceRow[] {
  return Array.from({ length: count }, (_value, index) => ({
    no: `${route}-${index}`,
    question: `${route.replace(/_/g, ' ')} customer wording ${index}`,
    status: 'PASS',
    reasons: '',
    route,
    expected_route: route
  }));
}

function acceptedSummary(): AcceptedQaSummary {
  return {
    qaSchemaVersion: 7,
    round: 'fixture',
    total: 100,
    completed: 100,
    pass: 100,
    bug: 0,
    review: 0,
    accepted: true,
    fatalError: null,
    sourceStable: true,
    semanticContracts: {
      planned: 100,
      pass: 100,
      missing: 0
    },
    independentAudit: {
      accepted: true,
      total: 100,
      fail: 0,
      violations: 0,
      semanticContractViolations: 0,
      silentAgreementViolations: 0,
      discrimination: {
        passed: true,
        known_bad_fixtures: { passed: true }
      }
    }
  };
}
