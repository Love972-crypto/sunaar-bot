import { getPublicEnabledLanguages, isCustomerReadyLanguage, type SupportedLanguageCode } from './languageService.js';
import type { LanguageReadinessAuditReport, TodayQaSummary } from './languageReadinessAuditService.js';
import type { LiveChannelE2eEvidence } from './liveChannelE2eService.js';
import type { ProductionPreflightReport, ProductionPreflightTarget } from './productionPreflightService.js';

export type ReleaseReadinessStatus = 'pass' | 'warn' | 'fail';
export type ReleaseReadinessVerdict = 'live_ready' | 'code_ready_dry_run' | 'not_ready';

export type ReleaseReadinessCheck = {
  id: string;
  status: ReleaseReadinessStatus;
  message: string;
};

export type ReleaseReadinessAuditReport = {
  generatedAt: string;
  evidenceVerifiedAt: string;
  target: ProductionPreflightTarget;
  accepted: boolean;
  verdict: ReleaseReadinessVerdict;
  qaSummaryPath: string;
  qaIntegrityPath: string | null;
  qaSummarySha256: string | null;
  qaSourceFingerprint: string | null;
  languageAuditPath: string;
  qaRound: string | null;
  total: number;
  pass: number;
  bug: number;
  review: number;
  readyLanguages: SupportedLanguageCode[];
  preflightAccepted: boolean;
  preflightFail: number;
  preflightWarn: number;
  liveEvidencePath?: string | null;
  checks: ReleaseReadinessCheck[];
  externalBlockers: string[];
};

export type ReleaseReadinessQaEvidence = {
  verifiedAt: string;
  integrityPath: string | null;
  summarySha256: string | null;
  sourceFingerprint: string | null;
  integrityPresent: boolean;
  integritySchemaValid: boolean;
  integrityRoundMatches: boolean;
  integrityQaSchemaMatches: boolean;
  integrityBindingsMatch: boolean;
  summaryPathBound: boolean;
  summaryArtifactValid: boolean;
  allArtifactsValid: boolean;
  qaSummaryFresh: boolean;
  integrityFresh: boolean;
  languageAuditFresh: boolean;
  evidenceChronologyValid: boolean;
  languageSummaryPathMatches: boolean;
  languageIntegrityPathMatches: boolean;
  languageRoundMatches: boolean;
  languageAuditExactMatch: boolean;
  languageAuditRecomputedAccepted: boolean;
  independentRegradeVerified: boolean;
  independentlyRegradedRows: number;
  currentSourceFingerprintMatches: boolean;
  error?: string | null;
};

export type ReleaseReadinessAuditInput = {
  target: ProductionPreflightTarget;
  qaSummaryPath: string;
  languageAuditPath: string;
  qaSummary: TodayQaSummary;
  languageAudit: LanguageReadinessAuditReport;
  qaEvidence: ReleaseReadinessQaEvidence;
  preflight: ProductionPreflightReport;
  liveEvidencePath?: string | null;
  liveEvidence?: LiveChannelE2eEvidence | null;
  publicApiOrigin?: string;
  now?: Date;
};

const requiredSuites = ['broad_public', 'typo_public', 'multilingual', 'channel_lead', 'regression'];

export function buildReleaseReadinessAuditReport(input: ReleaseReadinessAuditInput): ReleaseReadinessAuditReport {
  const checks: ReleaseReadinessCheck[] = [];
  const readyLanguages = getPublicEnabledLanguages()
    .filter((config) => isCustomerReadyLanguage(config.code))
    .map((config) => config.code);

  add(checks, !input.qaEvidence.error, {
    id: 'qa.evidence.verification',
    pass: 'QA and language evidence verification completed without an internal error.',
    fail: `QA and language evidence verification failed: ${input.qaEvidence.error ?? 'unknown error'}.`
  });
  add(checks, (input.qaSummary.qaSchemaVersion ?? 0) >= 7, {
    id: 'qa.schema',
    pass: 'QA summary uses schema 7+ with adaptive-script and independent semantic contracts.',
    fail: `QA summary schema is ${input.qaSummary.qaSchemaVersion ?? 'missing'}; release readiness requires schema 7 or newer.`
  });
  add(checks, input.qaEvidence.integrityPresent, {
    id: 'qa.integrity.present',
    pass: `QA integrity manifest is present at ${input.qaEvidence.integrityPath}.`,
    fail: 'QA integrity manifest is missing or unreadable.'
  });
  add(checks, input.qaEvidence.integritySchemaValid, {
    id: 'qa.integrity.schema',
    pass: 'QA integrity manifest schema is supported.',
    fail: 'QA integrity manifest schema is missing or unsupported.'
  });
  add(checks, input.qaEvidence.integrityRoundMatches, {
    id: 'qa.integrity.round',
    pass: 'QA integrity manifest round matches the selected summary.',
    fail: 'QA integrity manifest round does not match the selected summary.'
  });
  add(checks, input.qaEvidence.integrityQaSchemaMatches, {
    id: 'qa.integrity.qa_schema',
    pass: 'QA integrity manifest is bound to the selected QA schema.',
    fail: 'QA integrity manifest QA schema does not match the selected summary.'
  });
  add(checks, input.qaEvidence.integrityBindingsMatch, {
    id: 'qa.integrity.bindings',
    pass: 'QA source, generator, and case-plan fingerprints match the integrity manifest.',
    fail: 'QA source, generator, or case-plan fingerprint is not bound to the integrity manifest.'
  });
  add(checks, input.qaEvidence.summaryPathBound, {
    id: 'qa.integrity.summary_path',
    pass: 'The selected QA summary path is the exact summary bound by the integrity manifest.',
    fail: 'The selected QA summary path differs from the summary bound by its evidence.'
  });
  add(checks, input.qaEvidence.summaryArtifactValid, {
    id: 'qa.integrity.summary_hash',
    pass: `QA summary SHA-256 is valid (${input.qaEvidence.summarySha256}).`,
    fail: 'QA summary bytes or SHA-256 do not match the integrity manifest.'
  });
  add(checks, input.qaEvidence.allArtifactsValid, {
    id: 'qa.integrity.artifacts',
    pass: 'All required QA artifacts are present and match their integrity hashes.',
    fail: 'One or more required QA artifacts are missing, unreadable, or differ from the integrity manifest.'
  });
  add(checks, input.qaEvidence.currentSourceFingerprintMatches, {
    id: 'qa.source.current',
    pass: `Current source matches the QA source fingerprint (${input.qaEvidence.sourceFingerprint}).`,
    fail: 'Current source differs from the source fingerprint tested by QA.'
  });
  add(checks, input.qaEvidence.qaSummaryFresh, {
    id: 'qa.evidence.fresh',
    pass: 'QA summary is no older than 24 hours.',
    fail: `QA summary timestamp is stale or invalid: ${input.qaSummary.generated_at ?? 'missing'}.`
  });
  add(checks, input.qaEvidence.integrityFresh, {
    id: 'qa.integrity.fresh',
    pass: 'QA integrity manifest is no older than 24 hours.',
    fail: 'QA integrity manifest timestamp is stale or invalid.'
  });
  add(checks, input.qaSummary.total >= 100_000, {
    id: 'qa.100k.total',
    pass: `100k QA total is ${input.qaSummary.total}.`,
    fail: `100k QA total is ${input.qaSummary.total}, below required 100000.`
  });
  add(checks, input.qaSummary.completed === input.qaSummary.total, {
    id: 'qa.100k.completed',
    pass: `100k QA completed rows match total (${input.qaSummary.completed ?? input.qaSummary.total}).`,
    fail: `100k QA completed rows ${input.qaSummary.completed} do not match total ${input.qaSummary.total}.`
  });
  add(checks, input.qaSummary.accepted && input.qaSummary.pass === input.qaSummary.total && input.qaSummary.bug === 0 && input.qaSummary.review === 0, {
    id: 'qa.100k.clean',
    pass: '100k QA is accepted with bug 0 and review 0.',
    fail: `100k QA is not clean: accepted=${input.qaSummary.accepted}, pass=${input.qaSummary.pass}, bug=${input.qaSummary.bug}, review=${input.qaSummary.review}.`
  });
  const semanticContracts = input.qaSummary.semanticContracts;
  add(
    checks,
    Boolean(
      semanticContracts &&
        semanticContracts.planned === input.qaSummary.total &&
        semanticContracts.pass === input.qaSummary.total &&
        semanticContracts.missing === 0
    ),
    {
      id: 'qa.answer_contracts.all_rows',
      pass: `Every QA row has an independent semantic contract (${semanticContracts?.pass}/${semanticContracts?.planned}).`,
      fail: `Independent semantic-contract coverage is incomplete: planned=${semanticContracts?.planned ?? 0}, pass=${semanticContracts?.pass ?? 0}, missing=${semanticContracts?.missing ?? 'unknown'}.`
    }
  );
  const independentAudit = input.qaSummary.independentAudit;
  add(
    checks,
    Boolean(
      independentAudit &&
        independentAudit.accepted &&
        independentAudit.total === input.qaSummary.total &&
        independentAudit.fail === 0 &&
        independentAudit.violations === 0 &&
        (independentAudit.semanticContractViolations ?? 0) === 0 &&
        (independentAudit.silentAgreementViolations ?? 0) === 0 &&
        independentAudit.discrimination?.passed &&
        independentAudit.discrimination?.known_bad_fixtures?.passed
    ),
    {
      id: 'qa.independent_audit',
      pass: 'Independent audit, silent-agreement checks, and known-bad discrimination are clean.',
      fail: `Independent audit is missing or not clean: accepted=${independentAudit?.accepted ?? false}, fail=${independentAudit?.fail ?? 'unknown'}, violations=${independentAudit?.violations ?? 'unknown'}.`
    }
  );
  const goldContracts = input.qaSummary.goldEstimateContracts;
  add(
    checks,
    Boolean(
      goldContracts &&
        goldContracts.planned >= 1_000 &&
        goldContracts.pass === goldContracts.planned &&
        goldContracts.bug === 0 &&
        goldContracts.review === 0
    ),
    {
      id: 'qa.answer_contracts.gold_estimate',
      pass: `Independent gold-estimate contracts are clean (${goldContracts?.pass}/${goldContracts?.planned}).`,
      fail: `Independent gold-estimate contracts are missing or not clean: planned=${goldContracts?.planned ?? 0}, pass=${goldContracts?.pass ?? 0}, bug=${goldContracts?.bug ?? 0}, review=${goldContracts?.review ?? 0}.`
    }
  );

  for (const suite of requiredSuites) {
    const evidence = input.qaSummary.bySuite?.[suite];
    add(checks, Boolean(evidence) && evidence!.total > 0 && evidence!.bug === 0 && evidence!.review === 0, {
      id: `qa.suite.${suite}`,
      pass: `${suite} suite is present and clean.`,
      fail: `${suite} suite is missing or not clean.`
    });
  }

  add(checks, input.languageAudit.accepted && input.languageAudit.bug === 0 && input.languageAudit.review === 0, {
    id: 'languages.audit.clean',
    pass: 'Language readiness audit is accepted with bug 0 and review 0.',
    fail: `Language readiness audit is not clean: accepted=${input.languageAudit.accepted}, bug=${input.languageAudit.bug}, review=${input.languageAudit.review}.`
  });
  add(checks, input.languageAudit.total === input.qaSummary.total, {
    id: 'languages.audit.same_qa_total',
    pass: 'Language audit and 100k QA summary use the same total row count.',
    fail: `Language audit total ${input.languageAudit.total} does not match QA total ${input.qaSummary.total}.`
  });
  add(checks, input.languageAudit.minTotalRows === 100_000 && input.languageAudit.minRowsPerLanguage === 500, {
    id: 'languages.audit.release_thresholds',
    pass: 'Language audit used the release thresholds of 100000 total rows and 500 rows per ready language.',
    fail: `Language audit thresholds are total=${input.languageAudit.minTotalRows}, per-language=${input.languageAudit.minRowsPerLanguage}; expected 100000 and 500.`
  });
  add(checks, input.qaEvidence.languageSummaryPathMatches, {
    id: 'languages.audit.qa_summary_binding',
    pass: 'Language audit is bound to the exact selected QA summary path.',
    fail: 'Language audit references a different QA summary path.'
  });
  add(checks, input.qaEvidence.languageIntegrityPathMatches, {
    id: 'languages.audit.integrity_binding',
    pass: 'Language audit is bound to the selected QA integrity manifest.',
    fail: 'Language audit references a different or missing QA integrity manifest.'
  });
  add(checks, input.qaEvidence.languageRoundMatches, {
    id: 'languages.audit.round_binding',
    pass: 'Language audit round matches the selected QA summary and integrity manifest.',
    fail: 'Language audit round does not match the selected QA evidence.'
  });
  add(checks, input.qaEvidence.languageAuditFresh, {
    id: 'languages.audit.fresh',
    pass: 'Language audit is no older than 24 hours.',
    fail: `Language audit timestamp is stale or invalid: ${input.languageAudit.generatedAt}.`
  });
  add(checks, input.qaEvidence.evidenceChronologyValid, {
    id: 'languages.audit.chronology',
    pass: 'Integrity and language audit timestamps are not older than their QA source evidence.',
    fail: 'Integrity or language audit predates the QA summary it claims to verify.'
  });
  add(checks, input.qaEvidence.languageAuditExactMatch, {
    id: 'languages.audit.recomputed_match',
    pass: 'Stored language audit exactly matches a fresh recomputation from the selected QA evidence.',
    fail: 'Stored language audit differs from a fresh recomputation and cannot be trusted.'
  });
  add(checks, input.qaEvidence.languageAuditRecomputedAccepted, {
    id: 'languages.audit.recomputed_clean',
    pass: 'Freshly recomputed language readiness audit is accepted.',
    fail: 'Freshly recomputed language readiness audit is not accepted.'
  });
  add(
    checks,
    input.qaEvidence.independentRegradeVerified &&
      input.qaEvidence.independentlyRegradedRows === input.qaSummary.total &&
      input.languageAudit.independentlyRegradedRows === input.qaSummary.total,
    {
      id: 'languages.audit.independent_regrade',
      pass: `All ${input.qaSummary.total} QA rows were freshly and independently regraded.`,
      fail: `Independent regrade evidence is incomplete: verified=${input.qaEvidence.independentRegradeVerified}, recomputed=${input.qaEvidence.independentlyRegradedRows}, stored=${input.languageAudit.independentlyRegradedRows}, expected=${input.qaSummary.total}.`
    }
  );
  add(checks, sameSet(input.languageAudit.readyLanguages, readyLanguages), {
    id: 'languages.registry.covered',
    pass: `Language audit covers all ready languages: ${readyLanguages.join(', ')}.`,
    fail: `Language audit ready languages ${input.languageAudit.readyLanguages.join(', ')} do not match registry ${readyLanguages.join(', ')}.`
  });

  add(checks, input.preflight.accepted, {
    id: 'preflight.accepted',
    pass: `${input.target} production preflight is accepted.`,
    fail: `${input.target} production preflight is not accepted: fail=${input.preflight.fail}, warn=${input.preflight.warn}.`
  });
  for (const check of input.preflight.checks) {
    if (check.status === 'fail') {
      checks.push({ id: `preflight.${check.id}`, status: 'fail', message: check.message });
    }
  }

  if (input.target === 'live') addLiveEvidenceChecks(checks, input);

  if (input.target === 'dry_run') {
    checks.push({
      id: 'live_channels.not_claimed',
      status: 'warn',
      message: 'Dry-run release audit does not claim live WhatsApp/Facebook/Instagram go-live.'
    });
  }

  const externalBlockers = externalBlockersFor(input);
  const accepted = checks.every((check) => check.status !== 'fail');
  const verdict: ReleaseReadinessVerdict =
    accepted && input.target === 'live' ? 'live_ready' : accepted && input.target === 'dry_run' ? 'code_ready_dry_run' : 'not_ready';

  return {
    generatedAt: (input.now ?? new Date()).toISOString(),
    evidenceVerifiedAt: input.qaEvidence.verifiedAt,
    target: input.target,
    accepted,
    verdict,
    qaSummaryPath: input.qaSummaryPath,
    qaIntegrityPath: input.qaEvidence.integrityPath,
    qaSummarySha256: input.qaEvidence.summarySha256,
    qaSourceFingerprint: input.qaEvidence.sourceFingerprint,
    languageAuditPath: input.languageAuditPath,
    qaRound: input.qaSummary.round ?? null,
    total: input.qaSummary.total,
    pass: input.qaSummary.pass,
    bug: input.qaSummary.bug,
    review: input.qaSummary.review,
    readyLanguages,
    preflightAccepted: input.preflight.accepted,
    preflightFail: input.preflight.fail,
    preflightWarn: input.preflight.warn,
    liveEvidencePath: input.liveEvidencePath ?? null,
    checks,
    externalBlockers
  };
}

export function renderReleaseReadinessAuditMarkdown(report: ReleaseReadinessAuditReport) {
  const failed = report.checks.filter((check) => check.status === 'fail');
  const warnings = report.checks.filter((check) => check.status === 'warn');
  const lines = [
    '# Release Readiness Audit',
    '',
    `Generated: ${report.generatedAt}`,
    `Target: ${report.target}`,
    `Accepted: ${report.accepted}`,
    `Verdict: ${report.verdict}`,
    `Evidence verified: ${report.evidenceVerifiedAt}`,
    `QA round: ${report.qaRound ?? 'n/a'}`,
    `Total: ${report.total}`,
    `Pass: ${report.pass}`,
    `Bug: ${report.bug}`,
    `Review: ${report.review}`,
    `Preflight accepted: ${report.preflightAccepted}`,
    `Preflight fail: ${report.preflightFail}`,
    `Preflight warn: ${report.preflightWarn}`,
    '',
    '## Evidence',
    '',
    `- QA summary: ${report.qaSummaryPath}`,
    `- QA integrity manifest: ${report.qaIntegrityPath ?? 'missing'}`,
    `- QA summary SHA-256: ${report.qaSummarySha256 ?? 'unverified'}`,
    `- QA source fingerprint: ${report.qaSourceFingerprint ?? 'unverified'}`,
    `- Language audit: ${report.languageAuditPath}`,
    ...(report.target === 'live' ? [`- Live channel E2E evidence: ${report.liveEvidencePath ?? 'not provided'}`] : []),
    `- Ready languages: ${report.readyLanguages.join(', ')}`,
    '',
    '## Failed Checks',
    ''
  ];

  if (!failed.length) {
    lines.push('No failed checks.');
  } else {
    for (const check of failed) lines.push(`- ${check.id}: ${check.message}`);
  }

  lines.push('', '## Warnings', '');
  if (!warnings.length) {
    lines.push('No warnings.');
  } else {
    for (const check of warnings) lines.push(`- ${check.id}: ${check.message}`);
  }

  lines.push('', '## External Blockers', '');
  if (!report.externalBlockers.length) {
    lines.push('No external blockers recorded by this target.');
  } else {
    for (const blocker of report.externalBlockers) lines.push(`- ${blocker}`);
  }

  lines.push('', '## All Checks', '', ...report.checks.map((check) => `- ${check.status.toUpperCase()} ${check.id}: ${check.message}`));
  return `${lines.join('\n')}\n`;
}

function externalBlockersFor(input: ReleaseReadinessAuditInput) {
  const blockers: string[] = [];
  if (input.target === 'dry_run') {
    blockers.push('Live channel go-live still requires target=live preflight with real cloud credentials and a public HTTPS webhook URL.');
  } else if (!input.liveEvidence) {
    blockers.push('Fresh live WhatsApp, Facebook, and Instagram E2E evidence is missing.');
  } else if (!input.liveEvidence.accepted) {
    blockers.push('Live WhatsApp, Facebook, and Instagram E2E evidence is not accepted.');
  }
  for (const check of input.preflight.checks) {
    if (check.status !== 'fail') continue;
    if (
      check.id.includes('whatsapp') ||
      check.id.includes('meta') ||
      check.id.startsWith('live_channels.') ||
      check.id === 'web.origin.https' ||
      check.id.startsWith('api.public_origin') ||
      check.id === 'qa.offline'
    ) {
      blockers.push(check.message);
    }
  }
  return Array.from(new Set(blockers));
}

function addLiveEvidenceChecks(checks: ReleaseReadinessCheck[], input: ReleaseReadinessAuditInput) {
  const evidence = input.liveEvidence;
  add(checks, Boolean(evidence), {
    id: 'live_channels.evidence.present',
    pass: 'Live channel E2E evidence is present.',
    fail: 'Live channel E2E evidence is missing; run audit:live-channels with controlled test recipients.'
  });
  if (!evidence) return;

  add(checks, evidence.schemaVersion === 2, {
    id: 'live_channels.evidence.schema',
    pass: 'Live channel E2E evidence schema is supported.',
    fail: `Live channel E2E evidence schema ${evidence.schemaVersion} is not supported.`
  });
  add(checks, evidence.provenance === 'provider_observed', {
    id: 'live_channels.evidence.provenance',
    pass: 'Live channel evidence comes from provider-observed webhook events and receipts.',
    fail: `Live channel evidence provenance is ${evidence.provenance}; synthetic probes cannot prove live delivery.`
  });
  add(checks, evidence.accepted, {
    id: 'live_channels.evidence.accepted',
    pass: 'Live channel E2E evidence is accepted.',
    fail: 'Live channel E2E evidence is not accepted.'
  });

  const expectedOrigin = normalizeOrigin(input.publicApiOrigin ?? '');
  add(checks, Boolean(expectedOrigin) && normalizeOrigin(evidence.publicApiOrigin) === expectedOrigin, {
    id: 'live_channels.evidence.origin',
    pass: 'Live channel E2E evidence matches PUBLIC_API_ORIGIN.',
    fail: `Live channel E2E origin ${evidence.publicApiOrigin || '<empty>'} does not match configured PUBLIC_API_ORIGIN.`
  });

  const generatedAt = Date.parse(evidence.generatedAt);
  const ageMs = (input.now ?? new Date()).getTime() - generatedAt;
  const fresh = Number.isFinite(generatedAt) && ageMs >= -5 * 60_000 && ageMs <= 24 * 60 * 60_000;
  add(checks, fresh, {
    id: 'live_channels.evidence.fresh',
    pass: 'Live channel E2E evidence is no older than 24 hours.',
    fail: `Live channel E2E evidence is missing a valid recent timestamp: ${evidence.generatedAt}.`
  });

  for (const channelName of ['whatsapp', 'facebook', 'instagram'] as const) {
    const channel = evidence.channels?.[channelName];
    add(checks, Boolean(channel?.webhookVerification), {
      id: `live_channels.${channelName}.webhook_verification`,
      pass: `${channelName} live webhook verification passed.`,
      fail: `${channelName} live webhook verification did not pass.`
    });
    add(checks, Boolean(channel?.providerInboundObserved), {
      id: `live_channels.${channelName}.inbound`,
      pass: `${channelName} has a signature-verified provider-originated inbound event.`,
      fail: `${channelName} does not have a signature-verified provider-originated inbound event.`
    });
    add(checks, Boolean(channel?.outboundApiAccepted), {
      id: `live_channels.${channelName}.outbound_api_accepted`,
      pass: `${channelName} provider API accepted the outbound message.`,
      fail: `${channelName} provider API did not accept the outbound message.`
    });
    add(
      checks,
      Boolean(channel?.deliveryReceiptObserved) && ['delivered', 'read'].includes(channel?.deliveryStatus ?? ''),
      {
        id: `live_channels.${channelName}.delivery_receipt`,
        pass: `${channelName} has a signature-verified delivered/read receipt.`,
        fail: `${channelName} does not have a signature-verified delivered/read receipt.`
      }
    );
    add(checks, Boolean(channel?.recipientConfirmed), {
      id: `live_channels.${channelName}.recipient_confirmation`,
      pass: `${channelName} controlled recipient confirmed the message.`,
      fail: `${channelName} controlled recipient confirmation is missing.`
    });
  }
}

function normalizeOrigin(value: string) {
  return value.trim().replace(/\/+$/, '');
}

function add(
  checks: ReleaseReadinessCheck[],
  condition: boolean,
  messages: { id: string; pass: string; fail: string }
) {
  checks.push({
    id: messages.id,
    status: condition ? 'pass' : 'fail',
    message: condition ? messages.pass : messages.fail
  });
}

function sameSet(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((item) => right.includes(item));
}
