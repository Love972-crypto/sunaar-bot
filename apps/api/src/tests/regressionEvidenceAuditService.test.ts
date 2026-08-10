import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { TextDecoder } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import {
  auditRegressionEvidenceRows,
  readRegressionEvidenceFile,
  writeRegressionAuditArtifacts,
  type RegressionEvidenceInputRow
} from '../services/regressionEvidenceAuditService.js';

const temporaryDirectories = new Set<string>();

afterEach(async () => {
  await Promise.all([...temporaryDirectories].map((directory) => fs.rm(directory, { recursive: true, force: true })));
  temporaryDirectories.clear();
});

describe('regression evidence independent auditor', () => {
  it('accepts a valid row and proves impossible-pattern discrimination', () => {
    const report = auditRegressionEvidenceRows([validRow()]);

    expect(report).toMatchObject({
      total: 1,
      pass: 1,
      fail: 0,
      violation_count: 0,
      modal_22kt_10g_rate: 97400,
      accepted: true,
      discrimination: {
        passed: true,
        detected_rule: 'required_patterns',
        known_bad_fixtures: {
          total: 4,
          detected: 4,
          passed: true
        }
      }
    });
  });

  it.each([
    {
      label: 'blank semantic contract',
      rule: 'semantic_contract_coverage',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.required_patterns = '[]';
        row.any_required_patterns = '[]';
        row.expected_route = '';
      }
    },
    {
      label: 'required pattern',
      rule: 'required_patterns',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.required_patterns = patterns({ source: 'impossible required text', flags: 'i' });
      }
    },
    {
      label: 'any-required pattern',
      rule: 'any_required_patterns',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.any_required_patterns = patterns({ source: 'first impossible', flags: '' }, { source: 'second impossible', flags: '' });
      }
    },
    {
      label: 'forbidden pattern',
      rule: 'forbidden_patterns',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.forbidden_patterns = patterns({ source: '97,400', flags: '' });
      }
    },
    {
      label: 'anchored route regex',
      rule: 'route',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.route = 'prefix_gold_rate_suffix';
      }
    },
    {
      label: 'response language',
      rule: 'response_language',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.response_language = 'hi';
      }
    },
    {
      label: 'customer language',
      rule: 'customer_language',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.customer_language = 'hinglish';
      }
    },
    {
      label: 'script ratio',
      rule: 'script_ratio',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.expected_script = 'gurmukhi';
        row.min_script_ratio = 0.75;
        row.script_ratio = 0.2;
      }
    },
    {
      label: 'fallback reason',
      rule: 'language_fallback_reason',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.language_fallback_reason = 'low_confidence';
      }
    },
    {
      label: 'lead count',
      rule: 'lead_count',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.lead_count = 1;
      }
    },
    {
      label: 'event count',
      rule: 'event_count',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.event_count = 1;
      }
    },
    {
      label: 'duplicate count',
      rule: 'duplicate_count',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.duplicate_count = 1;
      }
    },
    {
      label: 'exact flag value',
      rule: 'actual_flags.lead_capture_required',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.actual_flags = JSON.stringify({ lead_capture_required: 'true' });
      }
    },
    {
      label: 'blank answer',
      rule: 'answer_not_blank',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = '';
      }
    },
    {
      label: 'UTF-8 replacement character',
      rule: 'answer_utf8_replacement_character',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = `${row.answer}\uFFFD`;
      }
    },
    {
      label: 'undefined template token',
      rule: 'answer_unresolved_template_token',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = `${row.answer} undefined`;
      }
    },
    {
      label: 'NaN template token',
      rule: 'answer_unresolved_template_token',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = `${row.answer} NaN`;
      }
    },
    {
      label: 'unresolved braces',
      rule: 'answer_unresolved_template_token',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = `${row.answer} {{amount}}`;
      }
    },
    {
      label: 'printf token',
      rule: 'answer_unresolved_template_token',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.answer = `${row.answer} %s`;
      }
    },
    {
      label: 'malformed regex evidence',
      rule: 'required_patterns_schema',
      mutate: (row: RegressionEvidenceInputRow) => {
        row.required_patterns = JSON.stringify([{ source: '[', flags: 'u' }]);
      }
    }
  ])('emits FAIL for a known-bad $label fixture', ({ mutate, rule }) => {
    const row = validRow();
    mutate(row);

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.fail).toBe(1);
    expect(report.failures).toEqual(expect.arrayContaining([expect.objectContaining({ failing_rule: rule })]));
  });

  it('rejects GST copy that the route and a loose grader both call correct but omits the 3% fact', () => {
    const row = validRow();
    row.suite = 'broad_public';
    row.category = 'gst_policy';
    row.question = 'gold par kitna tax lagega?';
    row.answer = 'GST and tax are confirmed on the final invoice.';
    row.route = 'gst_bill';
    row.expected_route = 'gst_bill';
    row.required_patterns = patterns({ source: 'gst|tax', flags: 'i' });
    row.any_required_patterns = '[]';
    row.forbidden_patterns = '[]';

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.silent_agreement_violation_count).toBeGreaterThan(0);
    expect(report.failures).toEqual(
      expect.arrayContaining([expect.objectContaining({ failing_rule: 'silent_agreement.gst_rate' })])
    );
  });

  it('rejects a pincode fallback even when the exported regex was forged to accept it', () => {
    const row = validRow();
    row.suite = 'broad_public';
    row.category = 'pincode';
    row.question = 'sir 140603 detail me';
    row.answer = 'Please share your city or pincode so I can help.';
    row.route = 'low_confidence_fallback';
    row.expected_route = 'low_confidence_fallback';
    row.required_patterns = patterns({ source: 'pincode', flags: 'i' });
    row.any_required_patterns = '[]';
    row.forbidden_patterns = '[]';

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.failures).toEqual(
      expect.arrayContaining([expect.objectContaining({ failing_rule: 'silent_agreement.pincode_route' })])
    );
  });

  it('accepts an explicit Hindi city or pincode follow-up for an online-order policy answer', () => {
    const row = validRow();
    row.suite = 'broad_public';
    row.category = 'online_custom_order';
    row.question = '\u0915\u0938\u094d\u091f\u092e \u0921\u093f\u091c\u093c\u093e\u0907\u0928 online order \u0939\u094b \u0938\u0915\u0924\u093e \u0939\u0948?';
    row.answer =
      'Online custom orders \u0938\u094d\u0935\u0940\u0915\u093e\u0930 \u0928\u0939\u0940\u0902 \u0939\u094b\u0924\u0947; \u0915\u0947\u0935\u0932 showroom visit \u092a\u0930 \u092a\u094d\u0930\u0915\u094d\u0930\u093f\u092f\u093e \u0939\u094b\u0924\u0940 \u0939\u0948. \u0936\u0939\u0930/6 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e \u092a\u093f\u0928\u0915\u094b\u0921 \u092c\u0924\u093e\u090f\u0902.';
    row.route = 'custom_design';
    row.customer_language = 'hi';
    row.response_language = 'hi';
    row.expected_language = 'hi';
    row.expected_customer_language = 'hi';
    row.expected_route = 'custom_design';
    row.required_patterns = patterns(
      { source: 'Online custom orders', flags: 'i' },
      { source: '\\u0936\\u0939\\u0930', flags: 'u' }
    );
    row.any_required_patterns = patterns({ source: 'showroom', flags: 'i' });
    row.forbidden_patterns = '[]';

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
  });

  it('treats blank, null, and none fallback values as equivalent', () => {
    const rows = ['', 'null', 'none'].map((actual, index) => ({
      ...validRow(index + 1),
      language_fallback_reason: actual,
      expected_fallback_reason: ['none', '', 'null'][index]
    }));

    const report = auditRegressionEvidenceRows(rows);

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
  });

  it('fails a Gurmukhi Punjabi question with a fully Roman answer', () => {
    const row = validRow();
    row.question = 'ਸੋਨੇ ਦਾ ਰੇਟ ਦੱਸੋ';
    row.answer = 'Aaj da Sunaar 22kt gold rate Rs.97,400/- (10g) 22kt.';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = 'gurmukhi';
    row.min_script_ratio = 0.3;
    row.script_ratio = 0;

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.failures).toEqual(expect.arrayContaining([expect.objectContaining({ failing_rule: 'script_ratio' })]));
  });

  it('fails when a Gurmukhi Punjabi row omits its script contract', () => {
    const row = validRow();
    row.question = '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B';
    row.answer = '\u0A05\u0A71\u0A1C \u0A26\u0A3E \u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A38\u0A39\u0A40 \u0A39\u0A48\u0964';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = '';
    row.min_script_ratio = 0;
    row.script_ratio = 0;
    row.required_patterns = '[]';
    row.any_required_patterns = '[]';

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ failing_rule: 'expected_script' }),
        expect.objectContaining({ failing_rule: 'min_script_ratio' })
      ])
    );
  });

  it('recomputes script ratio instead of trusting a forged exported value', () => {
    const row = validRow();
    row.question = '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B';
    row.answer = 'Aaj da Sunaar 22kt gold rate Rs.97,400/- (10g) 22kt.';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = 'gurmukhi';
    row.min_script_ratio = 0.3;
    row.script_ratio = 1;

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ failing_rule: 'script_ratio_evidence' }),
        expect.objectContaining({ failing_rule: 'script_ratio' })
      ])
    );
  });

  it('accepts a genuine letter-based Gurmukhi answer ratio', () => {
    const row = validRow();
    row.question = '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A26\u0A71\u0A38\u0A4B';
    row.answer = '\u0A05\u0A71\u0A1C \u0A26\u0A3E \u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F \u0A38\u0A39\u0A40 \u0A39\u0A48';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = 'gurmukhi';
    row.min_script_ratio = 0.3;
    row.script_ratio = 1;
    row.required_patterns = patterns({ source: '\u0A38\u0A4B\u0A28\u0A47 \u0A26\u0A3E \u0A30\u0A47\u0A1F', flags: 'u' });
    row.any_required_patterns = '[]';

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
  });

  it('accepts a Roman Punjabi question with a Roman Punjabi answer when no native script is required', () => {
    const row = validRow();
    row.question = 'sona da rate dasso paaji';
    row.answer = 'Aaj da Sunaar 22kt gold rate Rs.97,400/- (10g) 22kt.';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = '';
    row.min_script_ratio = 0;
    row.script_ratio = 0;

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(true);
    expect(report.fail).toBe(0);
  });

  it('fails when a Roman Punjabi question incorrectly forces Gurmukhi', () => {
    const row = validRow();
    row.question = 'sona da rate dasso paaji';
    row.answer = 'Aaj da Sunaar 22kt gold rate Rs.97,400/- (10g) 22kt.';
    row.customer_language = 'pa';
    row.response_language = 'pa';
    row.expected_language = 'pa';
    row.expected_customer_language = 'pa';
    row.expected_script = 'gurmukhi';
    row.min_script_ratio = 0.3;
    row.script_ratio = 0;

    const report = auditRegressionEvidenceRows([row]);

    expect(report.accepted).toBe(false);
    expect(report.failures).toEqual(expect.arrayContaining([expect.objectContaining({ failing_rule: 'expected_script' })]));
  });

  it('flags every observed 10g 22kt rate that differs from the modal rate', () => {
    const rows = [validRow(1), validRow(2), validRow(3)];
    rows[2].answer = "Today's Sunaar 22kt gold rate: Rs.98,000/- (10g) 22kt.";
    rows[2].required_patterns = patterns({ source: 'Rs\\.98,000/- \\(10g\\) 22kt', flags: 'i' });

    const report = auditRegressionEvidenceRows(rows);

    expect(report.modal_22kt_10g_rate).toBe(97400);
    expect(report.failures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          row_no: 3,
          failing_rule: 'modal_22kt_10g_rate',
          expected: '97400',
          actual: '[98000]'
        })
      ])
    );
  });

  it('writes UTF-8 JSON/Markdown and BOM-marked UTF-8 failure CSV with Indic text intact', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-regression-audit-'));
    temporaryDirectories.add(directory);
    const row = validRow();
    row.question = '\u0906\u091c \u0938\u094b\u0928\u0947 \u0915\u093e \u092d\u093e\u0935 \u0915\u094d\u092f\u093e \u0939\u0948?';
    row.answer = '\u0938\u094d\u092a\u0937\u094d\u091f \u0909\u0924\u094d\u0924\u0930';
    row.required_patterns = patterns({ source: 'impossible', flags: '' });
    row.any_required_patterns = '[]';
    const report = auditRegressionEvidenceRows([row]);

    const artifacts = await writeRegressionAuditArtifacts(report, path.join(directory, 'audit'));
    const jsonBytes = await fs.readFile(artifacts.json);
    const csvBytes = await fs.readFile(artifacts.failuresCsv);
    const markdownBytes = await fs.readFile(artifacts.markdown);
    const decoder = new TextDecoder('utf-8', { fatal: true });

    expect(csvBytes.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    expect(decoder.decode(jsonBytes)).toContain(row.question as string);
    expect(decoder.decode(csvBytes)).toContain(row.answer as string);
    expect(decoder.decode(markdownBytes)).toContain(row.question as string);
  });

  it('rejects invalid UTF-8 input bytes instead of silently corrupting Indic text', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'sunaar-invalid-utf8-'));
    temporaryDirectories.add(directory);
    const inputPath = path.join(directory, 'answers.csv');
    await fs.writeFile(inputPath, Buffer.from([0xff, 0xfe, 0xfd]));

    await expect(readRegressionEvidenceFile(inputPath)).rejects.toThrow('Invalid UTF-8 byte sequence');
  });
});

function validRow(no = 1): RegressionEvidenceInputRow {
  return {
    no,
    suite: 'regression',
    category: 'gold_rate',
    question: 'today gold rate?',
    answer: "Today's Sunaar 22kt gold rate: Rs.97,400/- (10g) 22kt.",
    confidence: 0.9,
    status: 'PASS',
    route: 'gold_rate',
    customer_language: 'en',
    response_language: 'en',
    expected_language: 'en',
    expected_customer_language: 'en',
    expected_route: 'gold_(?:rate|purity_rate)',
    language_fallback_reason: '',
    expected_fallback_reason: 'none',
    expected_script: '',
    min_script_ratio: 0,
    script_ratio: 0,
    required_patterns: patterns({ source: 'Rs\\.97,400/- \\(10g\\) 22kt', flags: 'i' }),
    any_required_patterns: patterns({ source: 'gold rate', flags: 'i' }, { source: '22kt', flags: 'i' }),
    forbidden_patterns: patterns({ source: 'private information', flags: 'i' }),
    expected_flags: JSON.stringify({ lead_capture_required: true }),
    actual_flags: JSON.stringify({ lead_capture_required: true, response_language: 'en' }),
    expected_lead_count: 0,
    lead_count: 0,
    expected_event_count: 0,
    event_count: 0,
    expected_duplicate_count: 0,
    duplicate_count: 0
  };
}

function patterns(...items: Array<{ source: string; flags: string }>) {
  return JSON.stringify(items);
}
