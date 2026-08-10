import fs from 'node:fs/promises';
import path from 'node:path';
import {
  buildProviderObservedLiveChannelEvidence,
  renderLiveChannelE2eMarkdown,
  runLiveChannelE2e,
  type LiveChannelE2eEvidence,
  type LiveChannelName,
  type ObservedChannelEvent
} from '../services/liveChannelE2eService.js';
import { resolveProjectPath } from '../utils/paths.js';
import { loadProjectEnv } from '../utils/projectEnv.js';

type Args = {
  mode: 'synthetic_probe' | 'provider_observed' | null;
  execute: boolean;
  confirmLiveSend: boolean;
  out: string;
  jsonOut: string;
};

const args = parseArgs(process.argv.slice(2));
if (!args.mode) {
  throw new Error('Choose --synthetic-probe or --observe-provider-events. Provider-observed mode is required for live release evidence.');
}

const env = loadProjectEnv();
assertLiveRuntime(env);
let evidence: LiveChannelE2eEvidence;

if (args.mode === 'synthetic_probe') {
  if (!args.execute || !args.confirmLiveSend) {
    throw new Error('Synthetic live sends are disabled. Add --execute --confirm-live-send after selecting controlled test recipients.');
  }
  evidence = await runLiveChannelE2e({
    config: {
      publicApiOrigin: required(env, 'PUBLIC_API_ORIGIN'),
      whatsappVerifyToken: required(env, 'WHATSAPP_VERIFY_TOKEN'),
      whatsappAppSecret: required(env, 'WHATSAPP_APP_SECRET'),
      whatsappTestRecipient: required(env, 'LIVE_WHATSAPP_TEST_RECIPIENT'),
      metaVerifyToken: required(env, 'META_VERIFY_TOKEN'),
      metaAppSecret: required(env, 'META_APP_SECRET'),
      facebookTestRecipient: required(env, 'LIVE_FACEBOOK_TEST_RECIPIENT'),
      instagramTestRecipient: required(env, 'LIVE_INSTAGRAM_TEST_RECIPIENT')
    }
  });
} else {
  evidence = await providerObservedEvidence(env);
}

const outPath = resolveProjectPath(args.out);
const jsonOutPath = resolveProjectPath(args.jsonOut);
await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.mkdir(path.dirname(jsonOutPath), { recursive: true });
await fs.writeFile(outPath, renderLiveChannelE2eMarkdown(evidence));
await fs.writeFile(jsonOutPath, `${JSON.stringify(evidence, null, 2)}\n`);

console.log(`Live channel evidence provenance: ${evidence.provenance}`);
console.log(`Live channel E2E accepted: ${evidence.accepted}`);
console.log(`Live channel E2E markdown written: ${outPath}`);
console.log(`Live channel E2E JSON written: ${jsonOutPath}`);
if (!evidence.accepted) process.exitCode = 1;

async function providerObservedEvidence(runtimeEnv: Record<string, string>) {
  const { closeDb, query } = await import('../db.js');
  try {
    const eventIds: Record<LiveChannelName, string> = {
      whatsapp: required(runtimeEnv, 'LIVE_WHATSAPP_INBOUND_MESSAGE_ID'),
      facebook: required(runtimeEnv, 'LIVE_FACEBOOK_INBOUND_MESSAGE_ID'),
      instagram: required(runtimeEnv, 'LIVE_INSTAGRAM_INBOUND_MESSAGE_ID')
    };
    const events = {} as Record<LiveChannelName, ObservedChannelEvent | null>;
    for (const channel of ['whatsapp', 'facebook', 'instagram'] as const) {
      const result = await query<ObservedChannelEvent>(
        `SELECT source_channel, external_message_id, chat_session_id, reply_payload,
                inbound_provenance, inbound_signature_verified, inbound_payload_sha256,
                outbound_status, provider_message_id, delivery_status,
                delivery_signature_verified, delivery_payload_sha256
         FROM channel_events
         WHERE source_channel = $1 AND external_message_id = $2
         LIMIT 1`,
        [channel, eventIds[channel]]
      );
      events[channel] = result.rows[0] ?? null;
    }
    return buildProviderObservedLiveChannelEvidence({
      publicApiOrigin: required(runtimeEnv, 'PUBLIC_API_ORIGIN'),
      events,
      webhookSubscriptionConfirmed: channelConfirmations(runtimeEnv, 'WEBHOOK_SUBSCRIPTION_CONFIRMED'),
      recipientConfirmed: channelConfirmations(runtimeEnv, 'RECIPIENT_CONFIRMED')
    });
  } finally {
    await closeDb();
  }
}

function channelConfirmations(envValues: Record<string, string>, suffix: string): Record<LiveChannelName, boolean> {
  return {
    whatsapp: envValues[`LIVE_WHATSAPP_${suffix}`] === '1',
    facebook: envValues[`LIVE_FACEBOOK_${suffix}`] === '1',
    instagram: envValues[`LIVE_INSTAGRAM_${suffix}`] === '1'
  };
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    mode: null,
    execute: false,
    confirmLiveSend: false,
    out: 'output/live-channel-e2e-evidence.md',
    jsonOut: 'output/live-channel-e2e-evidence.json'
  };
  for (const arg of argv) {
    if (arg === '--synthetic-probe') args.mode = 'synthetic_probe';
    else if (arg === '--observe-provider-events') args.mode = 'provider_observed';
    else if (arg === '--execute') args.execute = true;
    else if (arg === '--confirm-live-send') args.confirmLiveSend = true;
    else if (arg.startsWith('--out=')) args.out = arg.slice('--out='.length);
    else if (arg.startsWith('--json-out=')) args.jsonOut = arg.slice('--json-out='.length);
  }
  return args;
}

function assertLiveRuntime(env: Record<string, string>) {
  if (env.NODE_ENV !== 'production') throw new Error('NODE_ENV must be production for live E2E.');
  if (env.SUNAAR_QA_OFFLINE === '1') throw new Error('SUNAAR_QA_OFFLINE must be unset for live E2E.');
  if (env.WHATSAPP_SEND_MODE !== 'cloud') throw new Error('WHATSAPP_SEND_MODE must be cloud for live E2E.');
  if (env.META_SEND_MODE !== 'cloud') throw new Error('META_SEND_MODE must be cloud for live E2E.');
  const origin = required(env, 'PUBLIC_API_ORIGIN');
  if (new URL(origin).protocol !== 'https:') throw new Error('PUBLIC_API_ORIGIN must use HTTPS for live E2E.');
}

function required(env: Record<string, string>, name: string) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required for live E2E.`);
  return value;
}
