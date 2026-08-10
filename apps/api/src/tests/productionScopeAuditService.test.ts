import { describe, expect, it } from 'vitest';
import {
  buildProductionScopeAuditReport,
  renderProductionScopeAuditMarkdown,
  SCHEDULED_INDIAN_LANGUAGES
} from '../services/productionScopeAuditService.js';
import type { LanguageReadinessAuditReport } from '../services/languageReadinessAuditService.js';
import type { ReleaseReadinessAuditReport } from '../services/releaseReadinessAuditService.js';

const readyLanguages = [
  'en',
  'hi',
  'hinglish',
  'pa',
  'gu',
  'mr',
  'bn',
  'as',
  'or',
  'ne',
  'mai',
  'ks',
  'sd',
  'mni',
  'sat',
  'brx',
  'doi',
  'kok',
  'sa',
  'ta',
  'te',
  'kn',
  'ml',
  'ur'
] as const;

describe('production scope audit service', () => {
  it('fails the broader production goal when live release is still incomplete', () => {
    const report = buildProductionScopeAuditReport({
      languageAuditPath: 'language.json',
      dryRunReleasePath: 'dry.json',
      liveReleasePath: 'live.json',
      languageAudit: makeLanguageAudit(),
      dryRunRelease: makeRelease({ accepted: true, verdict: 'code_ready_dry_run', target: 'dry_run' }),
      liveRelease: makeRelease({ accepted: false, verdict: 'not_ready', target: 'live' }),
      now: new Date('2026-07-15T00:00:00.000Z')
    });

    expect(report.accepted).toBe(false);
    expect(report.verdict).toBe('code_ready_live_blocked');
    expect(report.missingScheduledIndianLanguages).toEqual([]);
    expect(renderProductionScopeAuditMarkdown(report)).toContain('- PASS languages.scheduled_indian.covered');
  });

  it('passes when the scheduled Indian language list and live release are complete', () => {
    const languageAudit = makeLanguageAudit();
    const allReadyCodes = [...SCHEDULED_INDIAN_LANGUAGES.map((language) => language.code), 'en', 'hinglish'];
    languageAudit.readyLanguages = allReadyCodes as never;
    const report = buildProductionScopeAuditReport({
      languageAuditPath: 'language.json',
      dryRunReleasePath: 'dry.json',
      liveReleasePath: 'live.json',
      languageAudit,
      dryRunRelease: makeRelease({ accepted: true, verdict: 'code_ready_dry_run', target: 'dry_run' }),
      liveRelease: makeRelease({ accepted: true, verdict: 'live_ready', target: 'live' }),
      readyLanguageCodes: allReadyCodes,
      now: new Date('2026-07-15T00:00:00.000Z')
    });

    expect(report.accepted).toBe(true);
    expect(report.verdict).toBe('fully_ready');
    expect(report.missingScheduledIndianLanguages).toEqual([]);
  });
});

function makeLanguageAudit(): LanguageReadinessAuditReport {
  return {
    generatedAt: '2026-07-15T00:00:00.000Z',
    summaryPath: 'summary.json',
    answersPath: 'answers.json',
    integrityPath: 'integrity.json',
    qaRound: 'unit',
    accepted: true,
    minTotalRows: 100_000,
    minRowsPerLanguage: 500,
    readyLanguages: [...readyLanguages],
    total: 100_000,
    pass: 100_000,
    bug: 0,
    review: 0,
    independentlyRegradedRows: 100_000,
    checks: [],
    languageEvidence: []
  };
}

function makeRelease(input: {
  accepted: boolean;
  verdict: ReleaseReadinessAuditReport['verdict'];
  target: ReleaseReadinessAuditReport['target'];
}): ReleaseReadinessAuditReport {
  return {
    generatedAt: '2026-07-15T00:00:00.000Z',
    evidenceVerifiedAt: '2026-07-15T00:00:01.000Z',
    target: input.target,
    accepted: input.accepted,
    verdict: input.verdict,
    qaSummaryPath: 'summary.json',
    qaIntegrityPath: 'integrity.json',
    qaSummarySha256: 'a'.repeat(64),
    qaSourceFingerprint: 'b'.repeat(64),
    languageAuditPath: 'language.json',
    qaRound: 'unit',
    total: 100_000,
    pass: 100_000,
    bug: 0,
    review: 0,
    readyLanguages: [...readyLanguages],
    preflightAccepted: input.accepted,
    preflightFail: input.accepted ? 0 : 1,
    preflightWarn: 0,
    checks: [],
    externalBlockers: input.accepted ? [] : ['live blocker']
  };
}
