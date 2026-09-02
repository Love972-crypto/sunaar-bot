import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveProjectPath } from '../utils/paths.js';

describe('production packaging contract', () => {
  it('ships the customer KB and starts through the migration/index bootstrap entrypoint', () => {
    const dockerfile = fs.readFileSync(resolveProjectPath('Dockerfile'), 'utf8');
    const dockerignore = fs.readFileSync(resolveProjectPath('.dockerignore'), 'utf8');
    const apiPackage = JSON.parse(fs.readFileSync(resolveProjectPath('apps/api/package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    const productionEntrypoint = fs.readFileSync(resolveProjectPath('apps/api/src/productionEntrypoint.ts'), 'utf8');

    expect(fs.existsSync(resolveProjectPath('data/sunaar_kb.jsonl'))).toBe(true);
    expect(dockerignore).toContain('!data/sunaar_kb.jsonl');
    expect(dockerfile).toContain('COPY --from=build /app/data/sunaar_kb.jsonl ./data/sunaar_kb.jsonl');
    expect(dockerfile).toContain('CMD ["node", "apps/api/dist/productionEntrypoint.js"]');
    expect(apiPackage.scripts.start).toBe('node dist/productionEntrypoint.js');
    expect(apiPackage.scripts['vectors:rebuild:prod']).toBe('node dist/scripts/rebuildVectors.js');
    expect(apiPackage.scripts['preflight:production:prod']).toBe('node dist/scripts/runProductionPreflight.js');
    expect(apiPackage.scripts['vectors:rebuild:prod']).not.toContain('tsx');
    expect(apiPackage.scripts['preflight:production:prod']).not.toContain('tsx');
    expect(dockerfile).toContain('RUN mkdir -p /data/uploads /data/chroma /app/data/model-cache');
    expect(dockerfile).toContain('/data/site-media');
    expect(dockerfile).toContain('RUN npm prune --omit=dev');
    expect(productionEntrypoint).toContain('await reconcileInterruptedIngestions()');
    expect(productionEntrypoint.indexOf('await reconcileInterruptedIngestions()')).toBeLessThan(
      productionEntrypoint.indexOf("await import('./server.js')")
    );
  });

  it('forwards the supported chat, embedding, and retrieval configuration into Compose', () => {
    const compose = fs.readFileSync(resolveProjectPath('docker-compose.yml'), 'utf8');
    expect(compose).toContain('WEB_ORIGIN: ${WEB_ORIGIN:?');
    expect(compose).toContain('PUBLIC_API_ORIGIN: ${PUBLIC_API_ORIGIN:?');
    expect(compose).toContain('TRUST_PROXY_HOPS: ${TRUST_PROXY_HOPS:?');
    expect(compose).not.toContain('WEB_ORIGIN:-http://localhost');
    expect(compose).not.toContain('PUBLIC_API_ORIGIN:-http://localhost');
    expect(compose).not.toContain('TRUST_PROXY_HOPS:-0');
    expect(compose).toContain('SITE_MEDIA_DIR: /data/site-media');
    expect(compose).toContain('PUBLIC_READ_RATE_LIMIT_PER_MINUTE: ${PUBLIC_READ_RATE_LIMIT_PER_MINUTE:-3000}');
    for (const variable of [
      'AI_API_KEY',
      'GEMINI_API_KEY',
      'AI_CHAT_MODEL',
      'AI_EMBEDDING_MODEL',
      'AI_EMBEDDING_REVISION',
      'AI_EMBEDDING_ARTIFACT_DIGEST',
      'EMBEDDING_CANARY_TIMEOUT_MS',
      'PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS',
      'EMBEDDING_DIMENSIONS',
      'LOCAL_EMBEDDING_POOLING',
      'LOCAL_EMBEDDING_DTYPE',
      'OLLAMA_BASE_URL',
      'VECTOR_TOP_K',
      'KB_HYBRID_ALPHA'
    ]) {
      expect(compose).toContain(`${variable}:`);
    }
  });

  it('documents explicit Graph versions and provider-observed live channel evidence', () => {
    const envExample = fs.readFileSync(resolveProjectPath('.env.example'), 'utf8');
    const compose = fs.readFileSync(resolveProjectPath('docker-compose.yml'), 'utf8');
    const runbook = fs.readFileSync(resolveProjectPath('docs/PRODUCTION_READINESS_RUNBOOK.md'), 'utf8');

    expect(envExample).toMatch(/^WHATSAPP_GRAPH_API_VERSION=$/m);
    expect(envExample).toMatch(/^META_GRAPH_API_VERSION=$/m);
    expect(envExample).toMatch(/^EMBEDDING_CANARY_TIMEOUT_MS=90000$/m);
    expect(envExample).toMatch(/^PRODUCTION_PREFLIGHT_RUNTIME_TIMEOUT_MS=120000$/m);
    expect(compose).toContain('WHATSAPP_GRAPH_API_VERSION: ${WHATSAPP_GRAPH_API_VERSION:-}');
    expect(compose).toContain('META_GRAPH_API_VERSION: ${META_GRAPH_API_VERSION:-}');
    expect(compose).not.toContain('WHATSAPP_GRAPH_API_VERSION:-v20.0');
    expect(compose).not.toContain('META_GRAPH_API_VERSION:-v20.0');
    for (const variable of [
      'LIVE_WHATSAPP_INBOUND_MESSAGE_ID',
      'LIVE_FACEBOOK_INBOUND_MESSAGE_ID',
      'LIVE_INSTAGRAM_INBOUND_MESSAGE_ID',
      'LIVE_WHATSAPP_WEBHOOK_SUBSCRIPTION_CONFIRMED',
      'LIVE_FACEBOOK_WEBHOOK_SUBSCRIPTION_CONFIRMED',
      'LIVE_INSTAGRAM_WEBHOOK_SUBSCRIPTION_CONFIRMED',
      'LIVE_WHATSAPP_RECIPIENT_CONFIRMED',
      'LIVE_FACEBOOK_RECIPIENT_CONFIRMED',
      'LIVE_INSTAGRAM_RECIPIENT_CONFIRMED'
    ]) {
      expect(envExample).toMatch(new RegExp(`^${variable}=`, 'm'));
    }

    expect(runbook).toContain('--observe-provider-events');
    expect(runbook).toContain('--synthetic-probe --execute --confirm-live-send');
    expect(runbook).toContain('never accepted as live release evidence');
    expect(runbook).not.toContain('WHATSAPP_GRAPH_API_VERSION=v20.0');
    expect(runbook).not.toContain('META_GRAPH_API_VERSION=v20.0');
  });

  it('ships a same-origin HTTPS proxy and a non-secret production environment template', () => {
    const nginx = fs.readFileSync(
      resolveProjectPath('apps/web/deploy/sunaarbystj.conf.example'),
      'utf8'
    );
    const productionEnv = fs.readFileSync(resolveProjectPath('deploy/production.env.template'), 'utf8');

    expect(nginx).toContain('server_name sunaarbystj.com www.sunaarbystj.com;');
    expect(nginx).toContain('location ^~ /api/');
    expect(nginx).toContain('proxy_pass http://127.0.0.1:4000;');
    expect(nginx).toContain('proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;');
    expect(nginx).toContain('include /etc/nginx/snippets/sunaar-spa-routes.conf;');
    expect(productionEnv).toMatch(/^WEB_ORIGIN=https:\/\/sunaarbystj\.com$/m);
    expect(productionEnv).toMatch(/^PUBLIC_API_ORIGIN=https:\/\/sunaarbystj\.com$/m);
    expect(productionEnv).toMatch(/^SITE_MEDIA_DIR=\/data\/site-media$/m);
    expect(productionEnv).toMatch(/^GOLD_RATE_FALLBACK_MODE=disabled$/m);
    expect(productionEnv).toMatch(/^WHATSAPP_SEND_MODE=dry_run$/m);
    expect(productionEnv).toMatch(/^META_SEND_MODE=dry_run$/m);
    expect(productionEnv).not.toContain('development-secret-change-before-production');
  });
});
