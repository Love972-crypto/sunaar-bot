import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../types.js';

const configMock = vi.hoisted(() => ({ DATABASE_PROVIDER: 'sqlite', SQLITE_DB_PATH: '' }));
vi.mock('../config.js', () => ({ config: configMock }));

let temporaryRoot = '';
let db: typeof import('../db.js') | null = null;
let content: typeof import('../services/siteContentService.js') | null = null;
let brain: typeof import('../services/publicTemplateBrain.js') | null = null;
let botFacts: typeof import('../services/publicBusinessFactsService.js') | null = null;

const owner: AuthUser = {
  id: 'canonical-store-owner',
  email: 'canonical-store-owner@example.com',
  fullName: 'Canonical Store Owner',
  role: 'owner',
  accessRank: 3
};

describe('published Website Admin store facts used by the public bot', () => {
  beforeEach(async () => {
    vi.resetModules();
    temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sunaar-canonical-store-'));
    configMock.SQLITE_DB_PATH = path.join(temporaryRoot, 'canonical-store.sqlite');
    db = await import('../db.js');
    const migrations = await import('../services/migrationService.js');
    await migrations.runMigrations();
    await db.query(
      `INSERT INTO users(id, email, password_hash, full_name, role_id)
       SELECT $1,$2,'test-hash',$3,id FROM roles WHERE name = 'owner'`,
      [owner.id, owner.email, owner.fullName]
    );
    content = await import('../services/siteContentService.js');
    await content.ensureSiteContentSeed();
    brain = await import('../services/publicTemplateBrain.js');
    botFacts = await import('../services/publicBusinessFactsService.js');
  });

  afterEach(async () => {
    await db?.closeDb().catch(() => undefined);
    db = null;
    content = null;
    brain = null;
    botFacts = null;
    fs.rmSync(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  it('refreshes store facts immediately after publish and never exposes a hidden branch', async () => {
    const before = await brain!.answerWithPublicTemplateBrain('Jaipur showroom address and phone');
    expect(before?.answer).toContain('Jaipur showroom');
    expect(before?.answer).toContain('+91 9875932144');

    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const jaipur = bootstrap.stores.find((store) => store.key === 'jaipur')!;
    const pitampura = bootstrap.stores.find((store) => store.key === 'pitampura')!;

    await content!.updateSiteStoreDraft(
      'jaipur',
      {
        content: {
          ...jaipur.draft!,
          name: 'Jaipur QA Flagship showroom',
          phone: '+91 9875932999',
          timing: '11:15 AM to 8:45 PM'
        },
        displayOrder: jaipur.displayOrder,
        isVisible: true
      },
      owner.id
    );
    await content!.updateSiteStoreDraft(
      'pitampura',
      {
        content: pitampura.draft!,
        displayOrder: pitampura.displayOrder,
        isVisible: false
      },
      owner.id
    );

    const publication = await content!.publishSiteDraft(owner);
    expect(publication.published).toBe(true);

    const after = await brain!.answerWithPublicTemplateBrain('Jaipur showroom address and phone');
    expect(after?.answer).toContain('Jaipur QA Flagship showroom');
    expect(after?.answer).toContain('+91 9875932999');
    expect(after?.answer).not.toContain('+91 9875932144');

    const hidden = await brain!.answerWithPublicTemplateBrain('Pitampura showroom address and phone');
    expect(hidden?.answer).toContain('not currently listed');
    expect(hidden?.answer).not.toContain('35, Nishant Kunj');
    expect(hidden?.answer).not.toContain('+91 90569-05222');
  });

  it('routes a newly published showroom by city and pincode, then removes it immediately when hidden', async () => {
    await content!.createSiteStoreDraft(
      {
        content: {
          key: 'amritsar-flagship',
          name: 'Amritsar Flagship showroom',
          city: 'Amritsar',
          address: 'Hall Bazaar, Amritsar, Punjab 143001',
          phone: '+91 98111-43001',
          timing: '10:30 AM to 8:15 PM',
          pincode: '143001',
          directionsUrl: 'https://maps.example/amritsar-flagship'
        },
        displayOrder: 6,
        isVisible: true
      },
      owner.id
    );
    expect((await content!.publishSiteDraft(owner)).published).toBe(true);

    const byCity = await brain!.answerWithPublicTemplateBrain('Amritsar showroom address and phone');
    expect(byCity?.resolved_intent).toBe('showroom');
    expect(byCity?.answer).toContain('Amritsar Flagship showroom');
    expect(byCity?.answer).toContain('+91 98111-43001');

    const byPincode = await brain!.answerWithPublicTemplateBrain('143001 nearest showroom');
    expect(byPincode?.resolved_intent).toBe('nearest_showroom');
    expect(byPincode?.answer).toContain('Hall Bazaar');

    const count = await brain!.answerWithPublicTemplateBrain('how many showrooms does Sunaar have?');
    expect(count?.answer).toContain('7');
    expect(count?.answer).toContain('Amritsar Flagship showroom');

    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const amritsar = bootstrap.stores.find((store) => store.key === 'amritsar-flagship')!;
    await content!.updateSiteStoreDraft(
      amritsar.key,
      { content: amritsar.draft!, displayOrder: amritsar.displayOrder, isVisible: false },
      owner.id
    );
    expect((await content!.publishSiteDraft(owner)).published).toBe(true);

    const hidden = await brain!.answerWithPublicTemplateBrain('Amritsar showroom address and phone');
    expect(hidden?.answer).not.toContain('Hall Bazaar');
    expect(hidden?.answer).not.toContain('+91 98111-43001');
  });

  it('uses the published bot-shared CRM contact in the final customer answer', async () => {
    const bootstrap = await content!.getWebsiteAdminBootstrap(owner);
    const crm = bootstrap.businessFacts.find((fact) => fact.key === 'contact.crm_helpline')!;
    await content!.updateSiteBusinessFactDraft(
      crm.key,
      {
        label: crm.label,
        category: crm.category,
        value: { ...crm.draft, phone: '+91 89999 10001' },
        isPublic: true,
        sharedWithBot: true
      },
      owner.id
    );
    expect((await content!.publishSiteDraft(owner)).published).toBe(true);

    const rawAnswer = await brain!.answerWithPublicTemplateBrain('mujhe manager ko complaint deni hai');
    const answer = await botFacts!.applyPublishedBusinessFactsToPublicAnswer(rawAnswer!);
    expect(answer.answer).toContain('+91 89999 10001');
    expect(answer.answer).not.toContain('89688 27022');
  });
});
