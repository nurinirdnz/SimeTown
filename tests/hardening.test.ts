import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Actor } from '@/server/auth/actor';
import { hashPassword } from '@/server/auth/password';
import { createSession } from '@/server/auth/session';
import type * as ConfigModule from '@/server/config';
import { parseConfig, type Config } from '@/server/config';
import { one, type Db } from '@/server/db/client';
import { T0, at, freshDb, makeGateWorker, makeHome, makeMerchant, makeResident, makeWorld, type World } from './helpers';

/** Regression tests for the December 2026 security pass: each block names the hole it keeps shut. */

let config: Config = parseConfig(process.env);
vi.mock('@/server/config', async (original) => ({ ...(await original<typeof ConfigModule>()), getConfig: () => config }));

const { routes } = await import('@/server/http/api');
const { createRouter } = await import('@/server/http/router');
const { assertPublicUrl, isPrivateAddress, safeFetch } = await import('@/server/http/outbound');
const { createPost } = await import('@/server/modules/community/posts');
const { acceptResponse, confirmResponse, respondToPost } = await import('@/server/modules/community/responses');
const { moderatePost } = await import('@/server/modules/community/moderation');
const { changeHome, deleteAccount } = await import('@/server/modules/identity/service');
const { createPass, scanPass } = await import('@/server/modules/tamu/service');
const { retentionCleanup } = await import('@/server/modules/retention');
const home = await import('@/server/modules/home-services/service');
const { ssoCookie } = await import('@/server/auth/session');

let db: Db;
let w: World;
let handle: (req: Request) => Promise<Response>;
const ORIGIN = 'http://kita.test';

async function call(method: string, path: string, opts: { as?: Actor; body?: unknown } = {}) {
  const headers = new Headers();
  if (opts.as) headers.set('cookie', `kita_session=${await createSession(db, opts.as.id, T0)}`);
  if (method !== 'GET') headers.set('origin', ORIGIN);
  if (opts.body !== undefined) headers.set('content-type', 'application/json');
  const res = await handle(new Request(`${ORIGIN}/api/v1${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }));
  const payload = (await res.json()) as { data?: any; error?: { code: string } }; // eslint-disable-line @typescript-eslint/no-explicit-any
  return { status: res.status, data: payload.data, error: payload.error };
}
const statusOf = async (table: 'posts' | 'visitor_passes' | 'service_bookings', id: string) =>
  (await one<{ status: string }>(db, `SELECT status FROM ${table} WHERE id = $1`, [id]))!.status;
const pass = (host: Actor) => createPass(db, host, { type: 'ONE_VISIT', visitorName: 'Ali Baba', validFrom: T0, validUntil: at(0.5) }, T0);

beforeAll(async () => {
  db = await freshDb();
  w = await makeWorld(db);
  handle = createRouter(routes, { prefix: '/api/v1', db: async () => db, now: () => T0 }).handle;
});
afterAll(() => db.close());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  config = parseConfig(process.env);
});

describe('hidden null characters', () => {
  it('are refused as a bad request in the address, the search and the body, never a server error', async () => {
    const resident = await makeResident(w);
    expect((await call('GET', `/posts?q=${encodeURIComponent('a\u0000b')}`, { as: resident })).status).toBe(400);
    expect((await call('GET', '/townships/%00/homes')).status).toBeLessThan(500);
    expect((await call('POST', '/assistant/ask', { as: resident, body: { message: 'hello\u0000there' } })).status).toBeLessThan(500);
  });
});

describe('addresses an admin types in (server-side request forgery)', () => {
  const hosted = (extra: Record<string, string> = {}) => { config = { ...config, APP_ENV: 'production', OUTBOUND_PRIVATE_HOSTS: [], ...extra } as Config; };
  const to = (...ips: string[]) => async () => ips;

  it('knows private, loopback and link-local addresses in every spelling', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe', 'nonsense']) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it('lets a hosted app call public https addresses only', async () => {
    hosted();
    await expect(assertPublicUrl('https://gw.example.com/open', to('93.184.216.34'))).resolves.toBeUndefined();
    await expect(assertPublicUrl('http://gw.example.com/open', to('93.184.216.34'))).rejects.toThrow(/https/);
    // One private answer among public ones is enough to refuse; so is a number written another way.
    await expect(assertPublicUrl('https://gw.example.com/open', to('93.184.216.34', '10.0.0.5'))).rejects.toThrow(/public/);
    for (const url of ['https://169.254.169.254/latest', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://[::ffff:127.0.0.1]/']) await expect(assertPublicUrl(url), url).rejects.toThrow(/public/);
    await expect(assertPublicUrl('file:///etc/passwd')).rejects.toThrow();
  });

  it('allows a private host the operator listed, and never follows a redirect', async () => {
    config = { ...config, APP_ENV: 'production', OUTBOUND_PRIVATE_HOSTS: ['gateway.internal'] } as Config;
    const fetched = vi.fn<typeof fetch>(async () => new Response('ok'));
    vi.stubGlobal('fetch', fetched);
    await safeFetch('https://gateway.internal/open', { method: 'POST' });
    expect(fetched.mock.calls[0]![1]).toMatchObject({ method: 'POST', redirect: 'error' });
  });
});

describe('courier company sign-in', () => {
  it('keeps its browser cookie away from scripts and other sites', () => {
    expect(ssoCookie('abc')).toMatch(/HttpOnly; SameSite=Lax; Max-Age=600/);
  });
});

describe('Komuniti posts taken down by staff', () => {
  it('cannot be confirmed, so they are neither rewarded nor brought back', async () => {
    const [author, helper] = [await makeResident(w), await makeResident(w)];
    const { id } = await createPost(db, author, { type: 'HELP', title: 'Need a hand', body: 'Moving a sofa on Sunday' } as Parameters<typeof createPost>[2], T0);
    await respondToPost(db, helper, id, T0);
    await acceptResponse(db, author, id, helper.id, {}, T0);
    await moderatePost(db, w.staff, id, { action: 'HIDE', note: 'Checking a complaint' } as Parameters<typeof moderatePost>[3], T0);
    await expect(confirmResponse(db, author, id, helper.id, T0)).rejects.toMatchObject({ code: 'POST_CLOSED' });
    expect(await statusOf('posts', id)).toBe('HIDDEN');
  });
});

describe('someone who has left a home', () => {
  it('can no longer let visitors in there: their passes end when they move', async () => {
    const mover = await makeResident(w);
    const stays = await makeResident(w, { homeId: mover.homeId! });
    const [theirs, housemates] = [await pass(mover), await pass(stays)];
    await changeHome(db, mover, { homeId: await makeHome(w), occupancy: 'TENANT' }, T0);
    expect(await statusOf('visitor_passes', theirs.id)).toBe('CANCELLED');
    expect(await statusOf('visitor_passes', housemates.id)).toBe('ACTIVE');
  });

  it('keeps passes when only owner or tenant changes', async () => {
    const resident = await makeResident(w);
    const p = await pass(resident);
    await changeHome(db, resident, { homeId: resident.homeId!, occupancy: 'TENANT' }, T0);
    expect(await statusOf('visitor_passes', p.id)).toBe('ACTIVE');
  });

  it('is refused at the gate even if a pass was somehow left active', async () => {
    const mover = await makeResident(w);
    const guard = await makeGateWorker(w, 'GUARD');
    const p = await pass(mover);
    await db.query('UPDATE users SET home_id = $2 WHERE id = $1', [mover.id, await makeHome(w)]);
    await expect(scanPass(db, guard, p.code, T0)).rejects.toMatchObject({ code: 'PASS_CANCELLED' });
  });

  it('has open service visits cancelled and the company told, and closing the account clears their own words', async () => {
    const resident = await makeResident(w);
    const company = await makeMerchant(w);
    await home.setMerchantKind(db, w.admin, company.merchantId!, 'SERVICES');
    await home.setServiceTrades(db, w.admin, company.merchantId!, ['PLUMBING'], T0);
    const listing = await home.saveListing(db, company, { category: 'PLUMBING', description: 'Leaks, blocked drains and water heaters.', pricing: 'INSPECTION', calloutFeeSen: 3000, priceNote: 'RM30 inspection' }, T0);
    const booking = await home.createBooking(db, resident, { listingId: listing.id, problem: 'Kitchen sink is leaking underneath.', preferredDate: '2026-11-03', preferredSlot: 'MORNING' }, T0);
    await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [resident.id, await hashPassword('a-long-password-1')]);
    await db.query(`INSERT INTO service_reports (township_id, booking_id, merchant_id, resident_id, category, description, created_at, updated_at) VALUES ($1, $2, $3, $4, 'OTHER', 'My private words about it', $5, $5)`, [w.townshipId, booking.id, company.merchantId, resident.id, T0]);
    await deleteAccount(db, resident, 'a-long-password-1', T0);
    expect(await statusOf('service_bookings', booking.id)).toBe('CANCELLED');
    expect(await one(db, `SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Booking cancelled by resident'`, [company.id])).toBeDefined();
    expect((await one<{ description: string }>(db, 'SELECT description FROM service_reports WHERE booking_id = $1', [booking.id]))!.description).not.toContain('private');
  });
});

describe('the AI budget', () => {
  const useAi = (extra: Record<string, string>) => {
    config = parseConfig({ ...process.env, AI_PROVIDER: 'openai', AI_API_KEY: 'test-key', AI_MODEL: 'test-model', ...extra });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ choices: [{ message: { content: 'Hello!' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } })));
  };
  const modeOf = async (as: Actor) => (await call('POST', '/assistant/ask', { as, body: { message: 'Hello' } })).data;

  it('is not given back by deleting conversations', async () => {
    useAi({ AI_ASSISTANT_DAILY_LIMIT: '1' });
    const resident = await makeResident(w);
    expect((await modeOf(resident)).mode).toBe('AI');
    await db.query('DELETE FROM assistant_conversations WHERE user_id = $1', [resident.id]);
    expect(await modeOf(resident)).toMatchObject({ mode: 'RULES', limited: true });
  });

  it('is small for someone whose home is not confirmed, who still gets rule answers', async () => {
    useAi({});
    const stranger = await makeResident(w, { status: 'PENDING' });
    const modes: string[] = [];
    for (let i = 0; i < 11; i++) modes.push((await modeOf(stranger)).mode);
    expect(modes.filter((m) => m === 'AI')).toHaveLength(10);
    expect(modes.at(-1)).toBe('RULES');
  });

  it('is really used by a model that takes tools only with reasoning off', async () => {
    useAi({ AI_MODEL: 'fussy-model' });
    const sent: { reasoning_effort?: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { reasoning_effort?: string };
      sent.push(body);
      return body.reasoning_effort === 'none'
        ? Response.json({ choices: [{ message: { content: 'Hello!' } }] })
        : Response.json({ error: { param: 'reasoning_effort' } }, { status: 400 });
    }));
    const resident = await makeResident(w);
    expect((await modeOf(resident)).mode).toBe('AI');
    expect((await modeOf(resident)).mode).toBe('AI');
    expect(sent.map((b) => b.reasoning_effort)).toEqual([undefined, 'none', 'none']); // asked once, then remembered
  });

  it('reads times to the model in township time, not UTC', async () => {
    useAi({});
    const resident = await makeResident(w);
    await pass(resident); // from T0: noon in Kuala Lumpur, 04:00 UTC
    const seen: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const last = (JSON.parse(String(init.body)) as { messages: { role: string; content: string }[] }).messages.at(-1)!;
      if (last.role !== 'tool') return Response.json({ choices: [{ message: { content: null, tool_calls: [{ id: 'c1', function: { name: 'get_my_visitor_passes', arguments: '{}' } }] } }] });
      seen.push(last.content);
      return Response.json({ choices: [{ message: { content: 'Done' } }] });
    }));
    expect((await modeOf(resident)).mode).toBe('AI');
    expect(seen[0]).toMatch(/12:00\s?pm/i);
    expect(seen[0]).not.toContain('T04:00');
  });

  it('has a ceiling for everyone together', async () => {
    await db.query(`DELETE FROM rate_limits WHERE key = 'assistant-ai:everyone'`);
    useAi({ AI_TOTAL_DAILY_LIMIT: '1' });
    expect((await modeOf(await makeResident(w))).mode).toBe('AI');
    expect((await modeOf(await makeResident(w))).mode).toBe('RULES');
  });
});

describe('what is kept and logged', () => {
  it('removes old notices about visitors with the visitor records, and keeps the rest', async () => {
    const resident = await makeResident(w);
    for (const link of ['/app/tamu', '/app/wallet']) await db.query(`INSERT INTO notifications (user_id, title, body, link, created_at) VALUES ($1, 'Old', 'Ali Baba is here', $2, $3)`, [resident.id, link, at(-91)]);
    await retentionCleanup(db, T0);
    expect((await db.query<{ link: string }>('SELECT link FROM notifications WHERE user_id = $1', [resident.id])).map((n) => n.link)).toEqual(['/app/wallet']);
  });

  it('never writes a visitor’s pass link to the log', async () => {
    const lines: string[] = [];
    for (const stream of [process.stdout, process.stderr]) vi.spyOn(stream, 'write').mockImplementation((chunk) => { lines.push(String(chunk)); return true; });
    for (const method of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args) => { lines.push(args.map(String).join(' ')); });
    await call('GET', '/passes/secret-token-value-that-must-not-leak');
    expect(lines.join('\n')).not.toContain('secret-token-value');
  });
});
