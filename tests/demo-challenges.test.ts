import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { one, type Db } from '@/server/db/client';
import { publicChallenges } from '@/server/modules/campaigns/service';
import { CHALLENGE_DAYS, DEMO_CHALLENGES, refreshDemoChallenges } from '../scripts/seed-live-challenges';
import { T0, at, expectFloatBalanced, freshDb, makeCampaign, makeWorld, type World } from './helpers';

/** The script that puts the demo's challenges back once they have ended. */

let db: Db;
let w: World;
const titles = DEMO_CHALLENGES.map((c) => c.title);
const run = (now: Date, apply = true) => refreshDemoChallenges(db, { now, apply, log: () => undefined });
const live = async (now: Date) => (await publicChallenges(db, now)).challenges as unknown as { title: string; funder: string }[];
const count = async () => (await one<{ n: number }>(db, 'SELECT count(*)::int AS n FROM campaigns'))!.n;

beforeAll(async () => {
  db = await freshDb();
  w = await makeWorld(db);
});
afterAll(() => db.close());

describe('demo challenges', () => {
  it('refuses a database without the demo accounts', async () => {
    await expect(run(T0)).rejects.toThrow('not a demo database');
    expect(await count()).toBe(0);
  });

  it('only reports what is missing until told to add it', async () => {
    await db.query(`UPDATE users SET email = 'staff@demo.kita.test' WHERE id = $1`, [w.staff.id]);
    await db.query(`UPDATE users SET email = 'admin@demo.kita.test' WHERE id = $1`, [w.admin.id]);
    const sponsor = await one<{ id: string }>(db, `INSERT INTO sponsors (name) VALUES ('Solar Cerah (demo sponsor)') RETURNING id`);
    await db.query(`INSERT INTO users (email, full_name, role, sponsor_id) VALUES ('sponsor@demo.kita.test', 'Demo Sponsor', 'SPONSOR', $1)`, [sponsor!.id]);
    expect(await run(T0, false)).toEqual(titles);
    expect(await count()).toBe(0);
  });

  it('adds each one funded and live, with the money balanced', async () => {
    expect(await run(T0)).toEqual(titles);
    const shown = await live(T0);
    expect(shown.map((c) => c.title).sort()).toEqual([...titles].sort());
    expect(shown.find((c) => c.title === 'Kitar Challenge')!.funder).toBe('Solar Cerah (demo sponsor)');
    await expectFloatBalanced(db);
  });

  it('adds nothing while they are running, and new ones once they end', async () => {
    expect(await run(at(1))).toEqual([]);
    expect(await count()).toBe(titles.length);
    const later = at(CHALLENGE_DAYS + 1);
    expect(await live(later)).toEqual([]);
    expect(await run(later)).toEqual(titles);
    expect(await live(later)).toHaveLength(titles.length);
    expect(await count()).toBe(titles.length * 2);
    await expectFloatBalanced(db);
  });

  it('funds a draft left by an interrupted run instead of adding a second one', async () => {
    const later = at(2 * CHALLENGE_DAYS + 3);
    await makeCampaign(w, { title: 'Kitar Challenge', startsAt: later, endsAt: at(2 * CHALLENGE_DAYS + 33) }, false);
    const before = await count();
    expect(await run(later)).toEqual(titles);
    expect(await count()).toBe(before + titles.length - 1);
    expect(await live(later)).toHaveLength(titles.length);
    await expectFloatBalanced(db);
  });
});
