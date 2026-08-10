import { getPublicEnabledLanguages, isCustomerReadyLanguage } from './languageService.js';
import type { LanguageReadinessAuditReport } from './languageReadinessAuditService.js';
import type { ReleaseReadinessAuditReport } from './releaseReadinessAuditService.js';

export type ProductionScopeStatus = 'pass' | 'warn' | 'fail';
export type ProductionScopeVerdict = 'fully_ready' | 'code_ready_live_blocked' | 'scope_incomplete';

export type ScheduledIndianLanguage = {
  code: string;
  displayName: string;
};

export type ProductionScopeCheck = {
  id: string;
  status: ProductionScopeStatus;
  message: string;
};

export type ProductionScopeAuditReport = {
  generatedAt: string;
  accepted: boolean;
  verdict: ProductionScopeVerdict;
  languageAuditPath: string;
  dryRunReleasePath: string;
  liveReleasePath: string;
  scheduledIndianLanguages: ScheduledIndianLanguage[];
  readyScheduledIndianLanguageCodes: string[];
  readyBusinessModes: string[];
  missingScheduledIndianLanguages: ScheduledIndianLanguage[];
  dryRunReleaseAccepted: boolean;
  liveReleaseAccepted: boolean;
  checks: ProductionScopeCheck[];
  nextWork: string[];
};

export type ProductionScopeAuditInput = {
  languageAuditPath: string;
  dryRunReleasePath: string;
  liveReleasePath: string;
  languageAudit: LanguageReadinessAuditReport;
  dryRunRelease: ReleaseReadinessAuditReport;
  liveRelease: ReleaseReadinessAuditReport;
  readyLanguageCodes?: readonly string[];
  now?: Date;
};

export const SCHEDULED_INDIAN_LANGUAGES: readonly ScheduledIndianLanguage[] = [
  { code: 'as', displayName: 'Assamese' },
  { code: 'bn', displayName: 'Bengali' },
  { code: 'brx', displayName: 'Bodo' },
  { code: 'doi', displayName: 'Dogri' },
  { code: 'gu', displayName: 'Gujarati' },
  { code: 'hi', displayName: 'Hindi' },
  { code: 'kn', displayName: 'Kannada' },
  { code: 'ks', displayName: 'Kashmiri' },
  { code: 'kok', displayName: 'Konkani' },
  { code: 'mai', displayName: 'Maithili' },
  { code: 'ml', displayName: 'Malayalam' },
  { code: 'mni', displayName: 'Manipuri' },
  { code: 'mr', displayName: 'Marathi' },
  { code: 'ne', displayName: 'Nepali' },
  { code: 'or', displayName: 'Odia' },
  { code: 'pa', displayName: 'Punjabi' },
  { code: 'sa', displayName: 'Sanskrit' },
  { code: 'sat', displayName: 'Santali' },
  { code: 'sd', displayName: 'Sindhi' },
  { code: 'ta', displayName: 'Tamil' },
  { code: 'te', displayName: 'Telugu' },
  { code: 'ur', displayName: 'Urdu' }
] as const;

const businessModes = new Set(['en', 'hinglish']);

export function buildProductionScopeAuditReport(input: ProductionScopeAuditInput): ProductionScopeAuditReport {
  const checks: ProductionScopeCheck[] = [];
  const readyCodes =
    input.readyLanguageCodes ??
    getPublicEnabledLanguages()
      .filter((config) => isCustomerReadyLanguage(config.code))
      .map((config) => config.code);
  const readySet = new Set<string>(readyCodes);
  const readyScheduledIndianLanguageCodes = SCHEDULED_INDIAN_LANGUAGES.filter((language) => readySet.has(language.code)).map(
    (language) => language.code
  );
  const missingScheduledIndianLanguages = SCHEDULED_INDIAN_LANGUAGES.filter((language) => !readySet.has(language.code));
  const readyBusinessModes = readyCodes.filter((code) => businessModes.has(code));

  add(checks, input.languageAudit.accepted && input.languageAudit.bug === 0 && input.languageAudit.review === 0, {
    id: 'language_audit.clean',
    pass: 'Current ready-language audit is accepted with bug 0 and review 0.',
    fail: `Current ready-language audit is not clean: accepted=${input.languageAudit.accepted}, bug=${input.languageAudit.bug}, review=${input.languageAudit.review}.`
  });
  add(checks, input.dryRunRelease.accepted && input.dryRunRelease.verdict === 'code_ready_dry_run', {
    id: 'release.dry_run.ready',
    pass: 'Dry-run release audit is accepted.',
    fail: `Dry-run release audit is not accepted: accepted=${input.dryRunRelease.accepted}, verdict=${input.dryRunRelease.verdict}.`
  });
  add(checks, input.liveRelease.accepted && input.liveRelease.verdict === 'live_ready', {
    id: 'release.live.ready',
    pass: 'Live release audit is accepted.',
    fail: `Live release audit is not accepted: accepted=${input.liveRelease.accepted}, verdict=${input.liveRelease.verdict}.`
  });
  add(checks, missingScheduledIndianLanguages.length === 0, {
    id: 'languages.scheduled_indian.covered',
    pass: 'All scheduled Indian languages are customer-ready in the registry.',
    fail: `Missing scheduled Indian languages: ${missingScheduledIndianLanguages
      .map((language) => `${language.displayName} (${language.code})`)
      .join(', ')}.`
  });
  add(checks, readyBusinessModes.includes('en') && readyBusinessModes.includes('hinglish'), {
    id: 'languages.business_modes.covered',
    pass: 'English and Hinglish business modes are ready.',
    fail: `Business modes are incomplete: ready=${readyBusinessModes.join(', ') || 'none'}.`
  });

  const accepted = checks.every((check) => check.status !== 'fail');
  const verdict: ProductionScopeVerdict = accepted
    ? 'fully_ready'
    : input.dryRunRelease.accepted && missingScheduledIndianLanguages.length === 0
      ? 'code_ready_live_blocked'
      : 'scope_incomplete';

  return {
    generatedAt: (input.now ?? new Date()).toISOString(),
    accepted,
    verdict,
    languageAuditPath: input.languageAuditPath,
    dryRunReleasePath: input.dryRunReleasePath,
    liveReleasePath: input.liveReleasePath,
    scheduledIndianLanguages: [...SCHEDULED_INDIAN_LANGUAGES],
    readyScheduledIndianLanguageCodes,
    readyBusinessModes,
    missingScheduledIndianLanguages,
    dryRunReleaseAccepted: input.dryRunRelease.accepted,
    liveReleaseAccepted: input.liveRelease.accepted,
    checks,
    nextWork: nextWorkFor(missingScheduledIndianLanguages, input.liveRelease)
  };
}

export function renderProductionScopeAuditMarkdown(report: ProductionScopeAuditReport) {
  const failed = report.checks.filter((check) => check.status === 'fail');
  const lines = [
    '# Production Scope Audit',
    '',
    `Generated: ${report.generatedAt}`,
    `Accepted: ${report.accepted}`,
    `Verdict: ${report.verdict}`,
    `Dry-run release accepted: ${report.dryRunReleaseAccepted}`,
    `Live release accepted: ${report.liveReleaseAccepted}`,
    '',
    '## Evidence',
    '',
    `- Language audit: ${report.languageAuditPath}`,
    `- Dry-run release audit: ${report.dryRunReleasePath}`,
    `- Live release audit: ${report.liveReleasePath}`,
    '',
    '## Language Scope',
    '',
    `- Scheduled Indian languages required: ${report.scheduledIndianLanguages
      .map((language) => `${language.displayName} (${language.code})`)
      .join(', ')}`,
    `- Ready scheduled Indian language codes: ${report.readyScheduledIndianLanguageCodes.join(', ') || 'none'}`,
    `- Ready business modes: ${report.readyBusinessModes.join(', ') || 'none'}`,
    '',
    '## Missing Scheduled Indian Languages',
    ''
  ];

  if (!report.missingScheduledIndianLanguages.length) {
    lines.push('None.');
  } else {
    for (const language of report.missingScheduledIndianLanguages) {
      lines.push(`- ${language.displayName} (${language.code})`);
    }
  }

  lines.push('', '## Failed Checks', '');
  if (!failed.length) {
    lines.push('No failed checks.');
  } else {
    for (const check of failed) lines.push(`- ${check.id}: ${check.message}`);
  }

  lines.push('', '## Next Work', '');
  if (!report.nextWork.length) {
    lines.push('No next work recorded by this audit.');
  } else {
    for (const item of report.nextWork) lines.push(`- ${item}`);
  }

  lines.push('', '## All Checks', '', ...report.checks.map((check) => `- ${check.status.toUpperCase()} ${check.id}: ${check.message}`));
  return `${lines.join('\n')}\n`;
}

function nextWorkFor(missingLanguages: ScheduledIndianLanguage[], liveRelease: ReleaseReadinessAuditReport) {
  const work: string[] = [];
  if (missingLanguages.length > 0) {
    work.push(
      `Add registry, detection, localization, QA categories, and 100k coverage for missing scheduled Indian languages: ${missingLanguages
        .map((language) => `${language.displayName} (${language.code})`)
        .join(', ')}.`
    );
  }
  if (!liveRelease.accepted) {
    work.push('Complete live HTTPS origin, cloud send modes, real WhatsApp/Facebook/Instagram credentials, and live E2E webhook tests.');
  }
  return work;
}

function add(
  checks: ProductionScopeCheck[],
  condition: boolean,
  messages: { id: string; pass: string; fail: string }
) {
  checks.push({
    id: messages.id,
    status: condition ? 'pass' : 'fail',
    message: condition ? messages.pass : messages.fail
  });
}
