import type { Actor } from '../src/server/auth/actor';
import { ACTOR_COLUMNS, toActor } from '../src/server/auth/session';
import { one, type Db } from '../src/server/db/client';
import { createCampaign, fundCampaign, type CampaignInput } from '../src/server/modules/campaigns/service';
import { campaignSplit } from '../src/shared/domain';

/**
 * Keeps the demo's challenges running. Each one has an end date, so a hosted demo runs out of them; this adds
 * a new copy of any that is no longer running. Created and funded through the app's own services, as staff and
 * an administrator would in the Campaigns console, so the ledger stays balanced. Ended challenges are left as
 * they are. Safe to run again: it adds only what is missing.
 */

const DOMAIN = 'demo.kita.test';
const DAY = 86_400_000;
export const CHALLENGE_DAYS = 180;

type DemoChallenge = Pick<CampaignInput, 'title' | 'description' | 'activity' | 'goalMetric' | 'goalTarget' | 'rewardPoints' | 'budgetSen'> & {
  /** Paid for by the demo sponsor; otherwise by the township. */
  sponsored: boolean;
  ref: string;
};

export const DEMO_CHALLENGES: DemoChallenge[] = [
  {
    title: 'Kitar Challenge', description: 'Recycle at any township kiosk and earn 300 points. One reward per resident.',
    activity: 'KITAR_DROPOFF', goalMetric: 'COUNT', goalTarget: 1, rewardPoints: 300, budgetSen: 200_000, sponsored: true, ref: 'KITAR',
  },
  {
    title: 'Green Mobility Challenge', description: 'Walk or cycle 10 km on the township loops and earn 200 points. Part-loops count: every bit you walk on a loop path adds up.',
    activity: 'GERAK_LOOP', goalMetric: 'QUANTITY', goalTarget: 10_000, rewardPoints: 200, budgetSen: 50_000, sponsored: false, ref: 'GERAK',
  },
  {
    title: 'Loop Finisher Challenge', description: 'Finish 3 whole township loops and earn 150 points. A loop counts only when every one of its checkpoints is ticked on the same day.',
    activity: 'GERAK_LOOP', goalMetric: 'COUNT', goalTarget: 3, rewardPoints: 150, budgetSen: 30_000, sponsored: false, ref: 'LOOPS',
  },
];

async function actorByLogin(db: Db, login: string): Promise<Actor | undefined> {
  const row = await one<Parameters<typeof toActor>[0]>(db, `SELECT ${ACTOR_COLUMNS} FROM users u WHERE lower(u.email) = lower($1)`, [`${login}@${DOMAIN}`]);
  return row ? toActor(row) : undefined;
}

/** Without `apply` it only says what it would add. Returns the titles that were (or would be) added. */
export async function refreshDemoChallenges(db: Db, input: { now: Date; apply: boolean; log: (line: string) => void }): Promise<string[]> {
  const { now, apply, log } = input;
  const [staff, admin, sponsor] = await Promise.all([actorByLogin(db, 'staff'), actorByLogin(db, 'admin'), actorByLogin(db, 'sponsor')]);
  // Only a demo database has these accounts, so a real township's money can never be touched.
  if (!staff || !admin) throw new Error('This is not a demo database: the demo staff or admin account is missing. Nothing was changed.');

  const added: string[] = [];
  for (const { sponsored, ref, ...challenge } of DEMO_CHALLENGES) {
    const current = await one<{ id: string; status: string; ends_at: Date }>(
      db,
      `SELECT id, status, ends_at FROM campaigns
        WHERE township_id = $1 AND title = $2 AND status IN ('FUNDED', 'DRAFT') AND ends_at > $3
        ORDER BY CASE status WHEN 'FUNDED' THEN 0 ELSE 1 END, ends_at DESC LIMIT 1`,
      [staff.townshipId, challenge.title, now],
    );
    if (current?.status === 'FUNDED') {
      log(`${challenge.title}: already there, ends ${new Date(current.ends_at).toISOString().slice(0, 10)}.`);
      continue;
    }
    added.push(challenge.title);
    if (!apply) {
      log(`${challenge.title}: would be ${current ? 'funded (it is waiting as a draft)' : `added for ${CHALLENGE_DAYS} days`}.`);
      continue;
    }
    const sponsorId = sponsored ? (sponsor?.sponsorId ?? null) : null;
    // A draft of the same name is one that was never funded, for example if an earlier run was interrupted.
    const id = current?.id ?? (await createCampaign(db, staff, {
      ...challenge, ...campaignSplit(sponsorId), sponsorId, perPersonCap: 1, startsAt: now, endsAt: new Date(now.getTime() + CHALLENGE_DAYS * DAY),
    })).id;
    await fundCampaign(db, admin, id, `DEMO-${ref}-${id.slice(0, 8).toUpperCase()}`, now);
    log(`${challenge.title}: ${current ? 'draft funded' : `added for ${CHALLENGE_DAYS} days`}.`);
  }
  return added;
}
