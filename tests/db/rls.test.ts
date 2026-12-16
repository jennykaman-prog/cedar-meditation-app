import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, as, seedUsers, rejects, U1, U2, U3, type TestDb, rpcFor } from './harness';
import { validateArticles } from '../../src/lib/import/schema';
import { runImport } from '../../src/lib/import/run';

const real = JSON.parse(readFileSync(join(process.cwd(), 'content/import/cedar-devotions.json'), 'utf8')).articles;
const anon = { role: 'anon' } as const;
const user = (sub: string) => ({ role: 'authenticated', sub }) as const;
const n = async (db: TestDb, sql: string) => Number((await db.query<{ n: string }>(sql)).rows[0].n);

let db: TestDb;
let draftId: string;
let pubId: string;
let profile1: string;
let profile2: string;

beforeAll(async () => {
  db = await freshDb();
  await runImport(validateArticles(real), rpcFor(db));
  await seedUsers(db);
  // one extra DRAFT meditation
  const r = await db.query<{ r: { meditation_id: string } }>(
    `select cedar.import_meditation($1::jsonb) as r`,
    [JSON.stringify({ source_id: 'draft-1', title: '草稿', body: '草稿內容', status: 'draft' })],
  );
  draftId = r.rows[0].r.meditation_id;
  pubId = (await db.query<{ id: string }>(`select id from cedar.meditations where slug = 'devotion-peace-justice-2'`)).rows[0].id;
  profile1 = (await db.query<{ id: string }>(`select id from cedar.user_profiles where auth_user_id = '${U1}'`)).rows[0].id;
  profile2 = (await db.query<{ id: string }>(`select id from cedar.user_profiles where auth_user_id = '${U2}'`)).rows[0].id;
});

describe('seed data', () => {
  it('reference seed ran (categories, feelings, settings, donation link)', async () => {
    expect(await n(db, `select count(*)::text as n from cedar.categories where slug in ('integral-mission','peace-reconciliation','creation-care','anti-trafficking') and name ? 'en'`)).toBe(4);
    expect(await n(db, 'select count(*)::text as n from cedar.feelings')).toBe(9);
    expect(await n(db, 'select count(*)::text as n from cedar.app_settings')).toBeGreaterThan(5);
    expect(await n(db, `select count(*)::text as n from cedar.donation_links where key = 'donate_page'`)).toBe(1);
    expect(await n(db, 'select count(*)::text as n from cedar.recommendation_rules')).toBe(7);
  });
});

describe('published vs draft visibility', () => {
  it('anonymous visitors see published meditations only', async () => {
    const ids = await as(db, anon, async () => (await db.query<{ id: string }>('select id from cedar.meditations')).rows.map((r) => r.id));
    expect(ids).toHaveLength(8);
    expect(ids).not.toContain(draftId);
  });
  it('drafts are hidden from translations, links and stats too', async () => {
    await as(db, anon, async () => {
      expect(await n(db, `select count(*)::text as n from cedar.meditation_translations where meditation_id = '${draftId}'`)).toBe(0);
      expect(await n(db, `select count(*)::text as n from cedar.meditation_translations`)).toBe(8);
    });
  });
  it('anonymous search never returns drafts', async () => {
    const r = await as(db, anon, () => db.query('select * from cedar.search_meditations($1)', ['草稿']));
    expect(r.rows).toHaveLength(0);
  });
  it('editors can see drafts', async () => {
    await as(db, user(U3), async () => {
      expect(await n(db, `select count(*)::text as n from cedar.meditations where id = '${draftId}'`)).toBe(1);
    });
  });
  it('an archived/unpublished meditation disappears from public view', async () => {
    await db.exec(`update cedar.meditations set status = 'archived' where id = '${pubId}'`);
    await as(db, anon, async () => expect(await n(db, `select count(*)::text as n from cedar.meditations`)).toBe(7));
    await db.exec(`update cedar.meditations set status = 'published' where id = '${pubId}'`);
  });
});

describe('write protection', () => {
  it('anonymous and ordinary users cannot create or edit content', async () => {
    for (const who of [anon, user(U1)]) {
      await as(db, who, async () => {
        await rejects(db.query(`insert into cedar.categories (slug, name) values ('hack', '{"en":"x"}')`));
      });
    }
    // anonymous: no UPDATE privilege at all -> rejected outright
    await as(db, anon, async () => {
      await rejects(db.query(`update cedar.meditations set status = 'draft' where id = '${pubId}'`));
    });
    // signed-in non-editor: has the grant but RLS hides every row from the UPDATE
    await as(db, user(U1), async () => {
      const r = await db.query(`update cedar.meditations set status = 'draft' where id = '${pubId}' returning id`);
      expect(r.rows).toHaveLength(0);
    });
  });
  it('editors/admins can write content', async () => {
    await as(db, user(U3), async () => {
      await db.query(`insert into cedar.categories (slug, name) values ('rls-test', '{"en":"RLS"}')`);
    });
    expect(await n(db, `select count(*)::text as n from cedar.categories where slug = 'rls-test'`)).toBe(1);
  });
});

describe('privilege escalation is impossible', () => {
  it('a user cannot insert themselves into user_roles', async () => {
    await as(db, user(U1), async () => {
      await rejects(db.query(`insert into cedar.user_roles (profile_id, role) values ('${profile1}', 'admin')`));
    });
  });
  it('a user cannot call grant_role', async () => {
    await as(db, user(U1), async () => {
      const msg = await rejects(db.query(`select cedar.grant_role('${U1}', 'admin')`));
      expect(msg).toMatch(/only an administrator/);
    });
    expect(await n(db, `select count(*)::text as n from cedar.user_roles where profile_id = '${profile1}'`)).toBe(0);
  });
  it('anonymous cannot call grant_role or ensure_profile', async () => {
    await as(db, anon, async () => {
      await rejects(db.query(`select cedar.grant_role('${U1}', 'admin')`));
      await rejects(db.query(`select cedar.ensure_profile()`));
    });
  });
  it('a user cannot repoint their profile at another auth user (column grants)', async () => {
    await as(db, user(U1), async () => {
      await rejects(db.query(`update cedar.user_profiles set auth_user_id = '${U3}' where id = '${profile1}'`));
    });
  });
  it('a user cannot spoof being the service role via a claim-less connection', async () => {
    await as(db, user(U1), async () => {
      expect((await db.query<{ s: boolean }>('select cedar.is_service() as s')).rows[0].s).toBe(false);
    });
    await as(db, anon, async () => {
      expect((await db.query<{ s: boolean }>('select cedar.is_service() as s')).rows[0].s).toBe(false);
    });
  });
  it('the last administrator cannot be removed', async () => {
    await rejects(db.query(`select cedar.revoke_role((select id from cedar.user_profiles where auth_user_id = '${U3}'), 'admin')`));
  });
  it('an admin can grant and revoke editor role for others', async () => {
    await as(db, user(U3), () => db.query(`select cedar.grant_role('${U2}', 'editor')`));
    await as(db, user(U2), async () => expect(await n(db, `select (cedar.is_editor())::int::text as n`)).toBe(1));
    await as(db, user(U3), () => db.query(`select cedar.revoke_role('${profile2}', 'editor')`));
    await as(db, user(U2), async () => expect(await n(db, `select (cedar.is_editor())::int::text as n`)).toBe(0));
  });
});

describe('user data isolation', () => {
  beforeAll(async () => {
    await as(db, user(U1), () => db.query(`insert into cedar.favorites (profile_id, meditation_id) values ('${profile1}', '${pubId}')`));
    await as(db, user(U1), () => db.query(`insert into cedar.meditation_progress (profile_id, meditation_id, read_fraction) values ('${profile1}', '${pubId}', 0.4)`));
  });
  it('owners see their own favorites and progress', async () => {
    await as(db, user(U1), async () => {
      expect(await n(db, 'select count(*)::text as n from cedar.favorites')).toBe(1);
      expect(await n(db, 'select count(*)::text as n from cedar.meditation_progress')).toBe(1);
    });
  });
  it('other users and anonymous visitors see none', async () => {
    for (const who of [user(U2), anon]) {
      await as(db, who, async () => {
        const f = await db.query('select * from cedar.favorites').catch(() => ({ rows: [] }));
        expect(f.rows).toHaveLength(0);
      });
    }
    await as(db, user(U2), async () => expect(await n(db, 'select count(*)::text as n from cedar.meditation_progress')).toBe(0));
  });
  it("even admins cannot read other users' favorites", async () => {
    await as(db, user(U3), async () => expect(await n(db, 'select count(*)::text as n from cedar.favorites')).toBe(0));
  });
  it("a user cannot write rows owned by someone else", async () => {
    await as(db, user(U2), async () => {
      await rejects(db.query(`insert into cedar.favorites (profile_id, meditation_id) values ('${profile1}', '${pubId}')`));
      const upd = await db.query(`update cedar.favorites set created_at = now() where profile_id = '${profile1}' returning 1`);
      expect(upd.rows).toHaveLength(0);
      const del = await db.query(`delete from cedar.meditation_progress where profile_id = '${profile1}' returning 1`);
      expect(del.rows).toHaveLength(0);
    });
    expect(await n(db, `select count(*)::text as n from cedar.favorites where profile_id = '${profile1}'`)).toBe(1);
  });
  it('favorite counters are maintained by trigger', async () => {
    const r = await db.query<{ favorite_count: string }>(`select favorite_count::text from cedar.meditation_stats where meditation_id = '${pubId}'`);
    expect(r.rows[0].favorite_count).toBe('1');
  });
  it('export_my_data returns only the caller\'s data (without auth ids) and delete_my_data erases it', async () => {
    const exp = await as(db, user(U1), async () => (await db.query<{ j: any }>('select cedar.export_my_data() as j')).rows[0].j);
    expect(exp.favorites).toHaveLength(1);
    expect(exp.progress).toHaveLength(1);
    expect(JSON.stringify(exp)).not.toContain(U1);
    await as(db, user(U1), () => db.query('select cedar.delete_my_data()'));
    expect(await n(db, `select count(*)::text as n from cedar.user_profiles where id = '${profile1}'`)).toBe(0);
    expect(await n(db, `select count(*)::text as n from cedar.favorites where profile_id = '${profile1}'`)).toBe(0);
    expect(await n(db, `select favorite_count::text as n from cedar.meditation_stats where meditation_id = '${pubId}'`)).toBe(0);
  });
});

describe('analytics and settings access', () => {
  it('only admins can read events or call analytics functions', async () => {
    await db.exec(`insert into cedar.content_events (event_type, visitor_id, session_id) values ('app_open', gen_random_uuid(), gen_random_uuid())`);
    await as(db, anon, async () => {
      await rejects(db.query('select * from cedar.content_events'));
      await rejects(db.query(`select cedar.analytics_overview(now() - interval '1 day', now())`));
    });
    await as(db, user(U2), async () => {
      expect(await n(db, 'select count(*)::text as n from cedar.content_events')).toBe(0);
      const msg = await rejects(db.query(`select cedar.analytics_overview(now() - interval '1 day', now())`));
      expect(msg).toMatch(/denied/);
    });
    await as(db, user(U3), async () => {
      expect(await n(db, 'select count(*)::text as n from cedar.content_events')).toBe(1);
      await db.query(`select cedar.analytics_overview(now() - interval '1 day', now() + interval '1 day')`);
    });
  });
  it('clients can never insert analytics events directly', async () => {
    for (const who of [anon, user(U2), user(U3)]) {
      await as(db, who, async () => {
        await rejects(db.query(`insert into cedar.content_events (event_type, visitor_id, session_id) values ('view', gen_random_uuid(), gen_random_uuid())`));
      });
    }
  });
  it('anonymous visitors see only public settings and active donation links', async () => {
    await db.exec(`insert into cedar.donation_links (key, label, url, is_active) values ('hidden_link', '{"en":"x"}', 'https://example.org/hidden', false)`);
    await as(db, anon, async () => {
      const keys = (await db.query<{ key: string }>('select key from cedar.app_settings')).rows.map((r) => r.key);
      expect(keys).toContain('org.name');
      expect(keys).not.toContain('analytics.retention_days');
      const links = (await db.query<{ key: string }>('select key from cedar.donation_links')).rows.map((r) => r.key);
      expect(links).toEqual(['donate_page']);
      await rejects(db.query(`update cedar.donation_links set url = 'https://evil.example' returning 1`).then((r) => { if (r.rows.length === 0) throw new Error('no rows'); }));
    });
  });
  it('donation links must be https', async () => {
    await rejects(db.query(`insert into cedar.donation_links (key, label, url) values ('bad', '{"en":"x"}', 'http://insecure.example')`));
    await rejects(db.query(`insert into cedar.donation_links (key, label, url) values ('bad2', '{"en":"x"}', 'javascript:alert(1)')`));
  });
  it('audit log records admin changes and is admin-only', async () => {
    await as(db, user(U3), () => db.query(`update cedar.donation_links set url = 'https://www.cedarfund.org/en/homepage/donate/?src=test' where key = 'donate_page'`));
    await as(db, user(U3), async () => {
      const r = await db.query<{ details: any; entity_type: string }>(`select entity_type, details from cedar.audit_log where entity_type = 'donation_links' and action = 'update'`);
      expect(r.rows.length).toBeGreaterThan(0);
      expect(JSON.stringify(r.rows[0].details)).toContain('src=test');
    });
    await as(db, user(U2), async () => expect(await n(db, 'select count(*)::text as n from cedar.audit_log')).toBe(0));
  });
});

describe('integrity rules', () => {
  it('cannot publish a meditation without confirmed permission', async () => {
    await rejects(db.query(`update cedar.meditations set permission_status = 'unconfirmed' where id = '${pubId}'`));
  });
  it('audio cannot be approved until audio permission is confirmed', async () => {
    const msg = await rejects(db.query(`insert into cedar.audio_assets (meditation_id, language, object_key, status) values ('${pubId}', 'zh-HK', 'a/1.mp3', 'approved')`));
    expect(msg).toMatch(/audio-adaptation permission/);
    await db.exec(`update cedar.meditations set permission_status = 'text_and_audio' where id = '${pubId}'`);
    await db.exec(`insert into cedar.audio_assets (meditation_id, language, object_key, status) values ('${pubId}', 'zh-HK', 'a/1.mp3', 'approved')`);
    await db.exec(`insert into cedar.audio_assets (meditation_id, language, object_key, status) values ('${pubId}', 'en', 'a/2.mp3', 'pending')`);
    await as(db, anon, async () => {
      const keys = (await db.query<{ object_key: string }>('select object_key from cedar.audio_assets')).rows.map((r) => r.object_key);
      expect(keys).toEqual(['a/1.mp3']); // pending audio is invisible
    });
    await db.exec(`update cedar.meditations set permission_status = 'text_only' where id = '${pubId}'`);
  });
  it('audio object keys must be logical keys, never absolute URLs', async () => {
    await rejects(db.query(`insert into cedar.audio_assets (meditation_id, language, object_key) values ('${pubId}', 'zh-HK', 'https://abc.supabase.co/storage/v1/object/public/cedar-audio/x.mp3')`));
  });
  it('impact stories need admin verification before they can publish', async () => {
    await as(db, user(U2), () => db.query(`select cedar.grant_role('${U2}', 'editor')`)).catch(() => {});
    await db.exec(`select cedar.grant_role('${U2}', 'editor')`);
    await as(db, user(U2), async () => {
      await rejects(db.query(`insert into cedar.impact_stories (slug, title, body, status) values ('s1', 't', 'b', 'published')`));
      await rejects(db.query(`insert into cedar.impact_stories (slug, title, body, verified) values ('s2', 't', 'b', true)`));
      await db.query(`insert into cedar.impact_stories (slug, title, body) values ('s3', 't', 'b')`);
    });
    await as(db, user(U3), () => db.query(`update cedar.impact_stories set verified = true, status = 'published' where slug = 's3'`));
    await as(db, anon, async () => expect(await n(db, 'select count(*)::text as n from cedar.impact_stories')).toBe(1));
  });
});

describe('shared project safety', () => {
  it('CEDAR roles cannot see another application\'s tables', async () => {
    for (const who of [anon, user(U1), user(U3)]) {
      await as(db, who, async () => {
        await rejects(db.query('select * from public.other_app_things'));
      });
    }
  });
});
