import { getConfig } from './config';
import { one, type Queryable } from './db/client';
import { ruleViolation } from './errors';
import type { Ctx } from './http/router';

/**
 * The hosted demo (APP_ENV=staging) is one site every visitor shares. These guards
 * keep it working for the next one: they refuse what would lock a demo sign-in out,
 * change the programme's rules or wipe demo content. People, shops and courier
 * companies a visitor adds are not touched, and nothing here runs anywhere else.
 * Routes name their guard in `demoGuard`, so seeding and jobs are never refused.
 */

const DEMO_EMAIL = '[@.]demo\\.kita\\.test$';
const demoEmail = new RegExp(DEMO_EMAIL, 'i');

export const isHostedDemo = () => getConfig().APP_ENV === 'staging';
export const isSharedDemo = (email: string | null | undefined) => isHostedDemo() && demoEmail.test(email ?? '');

/** The demo accounts' password for the sign-in page. Never shown outside the hosted demo, even if it is set. */
export const publicDemoPassword = () => (isHostedDemo() ? (getConfig().DEMO_LOGIN_PASSWORD ?? null) : null);

const refuse = () => ruleViolation('DEMO_ACCOUNT', 'This belongs to the shared demo, so it stays as it is for the next visitor.');

export async function isDemoMerchant(q: Queryable, merchantId: string): Promise<boolean> {
  return isHostedDemo() && Boolean(await one(q, 'SELECT 1 FROM users WHERE merchant_id = $1 AND email ~* $2 LIMIT 1', [merchantId, DEMO_EMAIL]));
}

/** Courier companies a shared demo sign-in works for, including those who sign in through the company. */
export async function demoCompanyIds(q: Queryable): Promise<Set<string>> {
  if (!isHostedDemo()) return new Set();
  const rows = await q.query<{ company_id: string }>(
    `SELECT a.company_id FROM courier_accounts a JOIN users u ON u.id = a.user_id WHERE u.email ~* $1
      UNION SELECT company_id FROM sim_directory WHERE email ~* $1`,
    [DEMO_EMAIL],
  );
  return new Set(rows.map((r) => r.company_id));
}

async function refuseDemoUser(q: Queryable, userId: string) {
  if (!isHostedDemo()) return;
  const user = await one<{ email: string | null }>(q, 'SELECT email FROM users WHERE id = $1', [userId]);
  if (isSharedDemo(user?.email)) throw refuse();
}

async function refuseDemoCompany(q: Queryable, companyId: string) {
  if ((await demoCompanyIds(q)).has(companyId)) throw refuse();
}

type C<B = unknown> = Pick<Ctx<B>, 'db' | 'actor' | 'params' | 'body'>;

export const demoGuards = {
  /** Programme-wide rules, the same for every visitor. */
  setting: () => {
    if (isHostedDemo()) throw ruleViolation('DEMO_SETTING', 'This setting is fixed on the public demo, so every visitor sees the same rules.');
  },
  /** As `setting`, but points a failed check paused can still be resumed. */
  programmeRules: (c: C<object>) => {
    const { issuance_paused, ...rest } = c.body as Record<string, unknown>;
    if (issuance_paused !== false || Object.keys(rest).length > 0) demoGuards.setting();
  },
  /** An organisation can gain people or come back, but not lose them or be switched off. */
  accessParty: (c: C<{ active?: boolean; removeMember?: string }>) => {
    if (c.body.active === false || c.body.removeMember) demoGuards.setting();
  },
  /** The signed-in person's own details. */
  self: (c: C) => {
    if (isSharedDemo(c.actor.email)) throw refuse();
  },
  /** Name and phone; an account that still lacks its phone can add it. */
  profile: async (c: C) => {
    if (isSharedDemo(c.actor.email) && (await one(c.db, 'SELECT 1 FROM users WHERE id = $1 AND phone IS NOT NULL', [c.actor.id]))) throw refuse();
  },
  /** The shop's address; a shop that still lacks one can add it. */
  shopAddress: async (c: C) => {
    if (isSharedDemo(c.actor.email) && (await one(c.db, 'SELECT 1 FROM merchants WHERE id = $1 AND address_line IS NOT NULL AND postcode IS NOT NULL AND city IS NOT NULL AND state IS NOT NULL', [c.actor.merchantId]))) throw refuse();
  },
  carerLink: async (c: C) => {
    if (isSharedDemo(c.actor.email) && (await one(c.db, `SELECT 1 FROM carer_links WHERE id = $1 AND status = 'ACTIVE'`, [c.params.linkId]))) throw refuse();
  },
  /** The person named in the address. */
  user: (c: C) => refuseDemoUser(c.db, c.params.userId!),
  teamMember: async (c: C<{ status: string }>) => {
    if (c.body.status !== 'ACTIVE') await refuseDemoUser(c.db, c.params.userId!);
  },
  /** Approving is fine; changing the stations of a demo courier who already works here is not. */
  courierStations: async (c: C) => {
    if (await one(c.db, `SELECT 1 FROM courier_accounts WHERE user_id = $1 AND status = 'ACTIVE'`, [c.params.userId])) await refuseDemoUser(c.db, c.params.userId!);
  },
  merchantStatus: async (c: C<{ status: string }>) => {
    if (c.body.status === 'SUSPENDED' && (await isDemoMerchant(c.db, c.params.merchantId!))) throw refuse();
  },
  merchant: async (c: C) => {
    if (await isDemoMerchant(c.db, c.params.merchantId!)) throw refuse();
  },
  company: (c: C) => refuseDemoCompany(c.db, c.params.companyId!),
  companyActive: async (c: C<{ active: boolean }>) => {
    if (!c.body.active) await refuseDemoCompany(c.db, c.params.companyId!);
  },
  /** Approving a waiting or suspended company is fine; suspending, revoking or changing the terms of a working one is not. */
  companyDecision: async (c: C<{ status: string }>) => {
    const waiting = c.body.status === 'ACTIVE' && !(await one(c.db, `SELECT 1 FROM courier_company_townships WHERE company_id = $1 AND status = 'ACTIVE'`, [c.params.companyId]));
    if (!waiting) await refuseDemoCompany(c.db, c.params.companyId!);
  },
};
