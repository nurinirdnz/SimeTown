import { randomUUID } from 'node:crypto';
import type { Actor } from '../src/server/auth/actor';
import { ACTOR_COLUMNS, toActor } from '../src/server/auth/session';
import { one, type Db } from '../src/server/db/client';
import { createPlace, setPlaceParty } from '../src/server/modules/akses/places';
import { acknowledgeIncident, confirmFix, reportIssue, submitResolution } from '../src/server/modules/akses/incidents';
import { answerHandoff, saveMessages } from '../src/server/modules/assistant/service';
import { addSignal, checkIn, decideDraft } from '../src/server/modules/banjir/agent';
import { assignHelpTask, markReached, reviewEvent } from '../src/server/modules/banjir/events';
import { closeCampaign, createCampaign, fundCampaign } from '../src/server/modules/campaigns/service';
import { flagPost, moderatePost, suspendResident } from '../src/server/modules/community/moderation';
import { createPost } from '../src/server/modules/community/posts';
import { acceptResponse, confirmResponse, respondToPost } from '../src/server/modules/community/responses';
import { acceptBooking, createBooking, reportBooking, updateServiceReport } from '../src/server/modules/home-services/service';
import { createUser, randomCode, verifyResident } from '../src/server/modules/identity/service';
import { reportProblem } from '../src/server/modules/incidents/triage';
import { decideAdjustment, recordMerchantDeposit, requestAdjustment, runSettlement } from '../src/server/modules/ledger/finance';
import { createAccount } from '../src/server/modules/ledger/ledger';
import { simulateFinish, simulateItem, simulateStart } from '../src/server/modules/kitar/machine';
import { requestAccessSession } from '../src/server/modules/lockers/access-sessions';
import { decideException, requestException } from '../src/server/modules/lockers/exceptions';
import { createSale, decideSale, refundSale } from '../src/server/modules/merchant/service';
import { notify } from '../src/server/modules/notifications';
import { createOffer, offerBalance } from '../src/server/modules/offers/service';
import { createReport, updateReport } from '../src/server/modules/reports/service';
import { levelFor } from '../src/shared/domain';
import { LEGAL } from '../src/shared/legal';
import type { NotificationCategory } from '../src/shared/notifications';
import { demoReportPhoto } from './seed-report-photos';

/**
 * Demo data for the screens the other seeds leave empty, so every role has something to show: past flood events
 * with their reports, questions to the township office, posts to moderate, home-service bookings and reports,
 * points corrections, a rejected registration, an admin account request, a closed campaign, shop statements,
 * locker access requests and an access problem that was fixed. Everything goes through the app's own services, so
 * money, history and rules stay true. The township is left calm: both flood events have ended.
 *
 * Each part is added once, on its own, only when its screen has nothing yet, so it is safe to run again and on
 * an older demo database. People, businesses and figures are invented.
 */

const DOMAIN = 'demo.kita.test';
const MIN = 60_000;
const DAY = 86_400_000;
const OLD = 3 * DAY;

async function actorByLogin(db: Db, login: string): Promise<Actor | undefined> {
  const row = await one<Parameters<typeof toActor>[0]>(db, `SELECT ${ACTOR_COLUMNS} FROM users u WHERE lower(u.email) = lower($1)`, [`${login}@${DOMAIN}`]);
  return row ? toActor(row) : undefined;
}

export async function seedFullDemo(db: Db, input: { passwordHash: string; now: Date; log: (line: string) => void }) {
  const { now, log } = input;
  const logins = ['aisyah', 'daniel', 'priya', 'hafiz', 'meiling', 'siti', 'arjun', 'karyan', 'zainab', 'admin', 'admin2', 'staff', 'guard', 'kafe', 'kedai', 'plumber', 'aircon', 'kemas'] as const;
  const found = await Promise.all(logins.map((l) => actorByLogin(db, l)));
  const missing = logins.filter((_, i) => !found[i]);
  if (missing.length) return log(`Full demo: skipped, these demo accounts are missing: ${missing.join(', ')}.`);
  const p = Object.fromEntries(logins.map((l, i) => [l, found[i]!])) as Record<(typeof logins)[number], Actor>;
  const townshipId = p.admin.townshipId!;
  const ago = (days: number, minutes = 0) => new Date(now.getTime() - days * DAY + minutes * MIN);
  const dayFrom = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(now.getTime() + days * DAY));
  const none = async (sql: string, params: unknown[] = []) => !(await one(db, sql, params));

  /**
   * Runs one step as if it happened at `at`: notifications and audit entries are stamped when written, so they are
   * given that moment too. Old ones count as read; `quiet` keeps long-past ones out of today's inboxes.
   */
  const step = async <T>(at: Date, run: (at: Date) => Promise<T>, quiet = false): Promise<T> => {
    const last = (await one<{ n: string; a: string }>(db, 'SELECT (SELECT coalesce(max(id), 0) FROM notifications)::text AS n, (SELECT coalesce(max(id), 0) FROM audit_log)::text AS a'))!;
    const result = await run(at);
    const old = quiet || now.getTime() - at.getTime() > OLD;
    await db.query('UPDATE notifications SET created_at = $2, read_at = CASE WHEN $3 THEN $2 ELSE read_at END, dismissed_at = CASE WHEN $4 THEN $2 ELSE dismissed_at END WHERE id > $1::bigint', [last.n, at, old, quiet]);
    await db.query('UPDATE audit_log SET created_at = $2 WHERE id > $1::bigint', [last.a, at]);
    return result;
  };

  /** One part of the demo. If one cannot be added (an older or changed database), say so and carry on with the rest. */
  const part = async (name: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (error) {
      console.warn(`  Full demo: "${name}" was not finished: ${error instanceof Error ? error.message : error}`);
    }
  };

  // --- Campaigns: one that has finished, with enough residents for its results to be shown -------------------
  await part('Campaigns', async () => {
    const title = 'Helping Hands Fortnight';
    if (!(await none('SELECT 1 FROM campaigns WHERE title = $1', [title]))) return;
    const sponsor = await one<{ sponsor_id: string }>(db, 'SELECT sponsor_id FROM users WHERE email = $1', [`sponsor@${DOMAIN}`]);
    if (!sponsor) return;
    const campaign = await step(ago(48), (at) => createCampaign(db, p.staff, {
      sponsorId: sponsor.sponsor_id, title, description: 'Help one neighbour through Komuniti and earn 100 points. One reward per resident.',
      activity: 'JIRAN_HELP', goalMetric: 'COUNT', goalTarget: 1, rewardPoints: 100, perPersonCap: 1,
      budgetSen: 60_000, poolBps: 6000, feeBps: 2500, costsBps: 1500, startsAt: at, endsAt: ago(30),
    }), true);
    await step(ago(48, 60), (at) => fundCampaign(db, p.admin, campaign.id, 'DEMO-SPONSOR-HELPING', at), true);
    const rows = await db.query<{ email: string }>(`SELECT email FROM users WHERE township_id = $1 AND role = 'RESIDENT' AND residency_status = 'VERIFIED' AND status = 'ACTIVE' AND email LIKE $2 ORDER BY email`, [townshipId, `%@${DOMAIN}`]);
    const residents = (await Promise.all(rows.map((r) => actorByLogin(db, r.email.split('@')[0]!)))).filter((r): r is Actor => !!r);
    const favours = [
      ['Carry a rice cooker box upstairs', 'It is a little heavy for me.'], ['Hold the ladder for ten minutes', 'I need to change a bulb on the porch.'],
      ['Help set up my new phone', 'I would like the messages in Bahasa Malaysia.'], ['Jump-start my car', 'The battery is flat. I have the cables.'],
      ['Take in a parcel this afternoon', 'I am back after 6 pm.'], ['Move two flower pots', 'They are too big for one person.'],
      ['Help fold the canopy', 'After the kenduri on Sunday evening.'], ['Read a letter with me', 'It is about my water bill.'],
      ['Feed the cat on Saturday', 'Two scoops in the morning, please.'], ['Pump up a bicycle tyre', 'My pump is broken.'],
      ['Lift to the clinic', 'My appointment is at 10 am.'], ['Fix a loose gate hinge', 'It only needs a screwdriver.'],
    ] as const;
    // Each resident helps the next one along, so everyone gives and gets a hand once.
    for (const [i, helper] of residents.entries()) {
      const asker = residents[(i + 1) % residents.length]!;
      const [favour, body] = favours[i % favours.length]!;
      const when = 46 - i;
      const post = await step(ago(when), async (at) => {
        const row = await createPost(db, asker, { type: 'HELP', title: favour, body }, at);
        await db.query('UPDATE posts SET created_at = $2 WHERE id = $1', [row.id, at]);
        return row;
      }, true);
      await step(ago(when, 60), (at) => respondToPost(db, helper, post.id, at), true);
      await step(ago(when, 90), (at) => acceptResponse(db, asker, post.id, helper.id, {}, at), true);
      await step(ago(when, 240), (at) => confirmResponse(db, asker, post.id, helper.id, at), true);
    }
    await step(ago(29), (at) => closeCampaign(db, p.admin, campaign.id, at), true);
    log('Campaigns: a finished sponsored campaign, with its results and refund.');
  });

  // --- Banjir: two past events, both over. A real one (warning, danger, help, all clear) and a false alarm -------
  await part('Banjir', async () => {
    if (await none('SELECT 1 FROM flood_events e JOIN flood_zones z ON z.id = e.zone_id WHERE z.township_id = $1', [townshipId])) {
      const zones = await db.query<{ id: string; name: string; status: string; level_pct: number; updated_at: Date }>('SELECT id, name, status, level_pct, updated_at FROM flood_zones WHERE township_id = $1', [townshipId]);
      const zone = (name: string) => zones.find((z) => z.name === name && z.status === 'NORMAL');
      const signal = (zoneId: string, at: Date, reading: { source: 'SENSOR' | 'CAMERA'; levelPct: number } | { source: 'RAIN'; rainMmHr: number }) =>
        step(at, () => db.tx((tx) => addSignal(tx, { zoneId, confidence: reading.source === 'CAMERA' ? 0.9 : null, ...reading }, at)), true);
      const eventOf = async (zoneId: string) => (await one<{ id: string }>(db, 'SELECT id FROM flood_events WHERE zone_id = $1 ORDER BY started_at DESC LIMIT 1', [zoneId]))?.id;
      const finish = (z: (typeof zones)[number]) => db.query('UPDATE flood_zones SET level_pct = $2, updated_at = $3 WHERE id = $1', [z.id, z.level_pct, z.updated_at]);

      const falseAlarm = zone('Elmina Valley 3, 4 & 5');
      if (falseAlarm) {
        const at = (m: number) => ago(23, m);
        await signal(falseAlarm.id, at(0), { source: 'SENSOR', levelPct: 78 });
        await signal(falseAlarm.id, at(2), { source: 'SENSOR', levelPct: 79 });
        const draft = await one<{ id: string }>(db, `SELECT id FROM flood_messages WHERE zone_id = $1 AND status = 'DRAFT'`, [falseAlarm.id]);
        if (draft) await step(at(4), (t) => decideDraft(db, p.staff, draft.id, { action: 'SEND' }, t), true);
        for (const m of [10, 25, 40, 55]) await signal(falseAlarm.id, at(m), { source: 'SENSOR', levelPct: 20 });
        await signal(falseAlarm.id, at(56), { source: 'CAMERA', levelPct: 18 });
        const event = await eventOf(falseAlarm.id);
        if (event) await step(ago(22), (t) => reviewEvent(db, p.admin, event, { falseAlarm: true, note: 'A branch was caught on the gauge. The drain was never above 20%. The gauge was cleaned and checked.' }, t), true);
        await finish(falseAlarm);
      }

      const flooded = zone('Elmina Gardens');
      if (flooded) {
        const at = (m: number) => ago(9, m);
        await signal(flooded.id, at(0), { source: 'RAIN', rainMmHr: 62 });
        await signal(flooded.id, at(3), { source: 'SENSOR', levelPct: 77 });
        await signal(flooded.id, at(5), { source: 'SENSOR', levelPct: 80 }); // two sources agree: the warning goes out
        await step(at(9), (t) => checkIn(db, p.karyan, 'SAFE', t), true);
        await signal(flooded.id, at(20), { source: 'SENSOR', levelPct: 91 });
        await signal(flooded.id, at(22), { source: 'CAMERA', levelPct: 92 });
        await signal(flooded.id, at(24), { source: 'SENSOR', levelPct: 93 }); // and again at the danger level
        const event = await eventOf(flooded.id);
        await step(at(26), (t) => checkIn(db, p.zainab, 'NEED_HELP', t), true);
        await step(at(27), (t) => checkIn(db, p.karyan, 'SAFE', t), true);
        if (event) {
          const task = await step(at(29), (t) => assignHelpTask(db, p.staff, { eventId: event, userId: p.zainab.id, assignedTo: p.guard.id, note: 'Uses a walking frame. Take the car to the front gate.' }, t), true);
          await step(at(41), (t) => markReached(db, p.guard, task.id, t), true);
        }
        await step(at(45), (t) => checkIn(db, p.zainab, 'SAFE', t), true);
        for (const [m, level] of [[70, 52], [85, 44], [100, 36], [110, 31]] as const) await signal(flooded.id, at(m), { source: 'SENSOR', levelPct: level });
        await signal(flooded.id, at(111), { source: 'CAMERA', levelPct: 30 }); // low for 30 minutes and the camera agrees: all clear
        if (event) await step(ago(8), (t) => reviewEvent(db, p.admin, event, { falseAlarm: false, note: 'Heavy rain for an hour. The lake path was under water. Everyone on the help list was reached.' }, t), true);
        await finish(flooded);
      }
      log('Banjir: two past flood events (a real one and a false alarm), with check-ins, help and reviews.');
    }
  });

  // --- Lapor: Aisyah's own report that was fixed, and Daniel's cases ------------------------------------------
  await part('Lapor', async () => {
    if (await none(`SELECT 1 FROM reports WHERE reporter_id = $1 AND status IN ('RESOLVED', 'REJECTED')`, [p.aisyah.id])) {
      const place = 'Jalan Metafasa U16/171, near the surau';
      const zoneId = (await one<{ id: string }>(db, `SELECT id FROM flood_zones WHERE township_id = $1 AND name = 'Elmina Valley 1 & 2'`, [townshipId]))?.id;
      const photo = await demoReportPhoto(place);
      const report = await step(ago(12), (at) => createReport(db, p.aisyah, { description: 'The street light near the surau stays on all day.', locationText: place, zoneId, photo }, at));
      await step(ago(11), (at) => updateReport(db, p.staff, report.id, { status: 'IN_PROGRESS', staffNote: 'The contractor will check the light sensor.' }, at));
      await step(ago(9, 300), (at) => updateReport(db, p.staff, report.id, { status: 'RESOLVED', staffNote: 'The light sensor was replaced. Thank you for telling us.' }, at));
      log('Lapor: a finished community report for Aisyah.');
    }
    const cases = (module: string) => none('SELECT 1 FROM incidents WHERE user_id = $1 AND module = $2', [p.daniel.id, module]);
    if (await cases('KITAR')) {
      await step(ago(0, -200), (at) => reportProblem(db, p.daniel, { context: 'KITAR', reason: 'BIN_FAULT', note: 'The bin at Elmina Gardens did not open after I scanned the code.' }, at));
      log('Lapor: a Kitar report for Daniel.');
    }
    if (await cases('PARCELS')) {
      const shelf = await one<{ id: string }>(db, `SELECT id FROM parcels WHERE home_id = $1 AND status = 'WAITING' ORDER BY logged_at DESC LIMIT 1`, [p.daniel.homeId]);
      if (shelf) {
        await step(ago(0, -170), (at) => reportProblem(db, p.daniel, { context: 'GUARD_WAITING', reason: 'GUARD_REFUSED', guardParcelId: shelf.id, note: 'The counter was closed when I came at 9.30 pm.' }, at));
        log('Lapor: a parcel report for Daniel.');
      }
    }
  });

  // --- The Assistant: questions handed to the township office ---------------------------------------------------
  await part('The Assistant', async () => {
    if (await none('SELECT 1 FROM assistant_handoffs WHERE township_id = $1', [townshipId])) {
      const askOffice = (who: Actor, question: string, when: Date) => step(when, async (at) => {
        const { conversationId } = await saveMessages(db, who, { messages: [
          { role: 'USER', text: question },
          { role: 'ASSISTANT', text: 'I am not sure about this one, so I have sent your question to the township office. Their reply will appear here.' },
        ] }, at);
        const row = await one<{ id: string }>(db, 'INSERT INTO assistant_handoffs (township_id, user_id, conversation_id, question, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id', [townshipId, who.id, conversationId, question, at]);
        await notify(db, [p.staff.id, p.admin.id, p.admin2.id], { title: 'A resident asked the township office', body: question, link: '/console/assistant' });
        return row!.id;
      });
      const answered = await askOffice(p.priya, 'Can I book the community hall for my daughter’s birthday in the evening?', ago(4));
      await step(ago(4, 150), (at) => answerHandoff(db, p.staff, answered, 'Yes. The hall is open for private events until 10 pm. Please come to the township office with your preferred date and we will check it for you.', at));
      await askOffice(p.meiling, 'Boleh saya tanam pokok mangga di hadapan rumah saya?', ago(1, 60));
      await askOffice(p.aisyah, 'Is there a size limit for renovation lorries coming through the main gate?', ago(0, -140));
      log('Assistant: three questions for the township office, one answered.');
    }
  });

  // --- Komuniti: posts to review, one removed, and a suspended resident -------------------------------------------
  await part('Komuniti', async () => {
    if (await none('SELECT 1 FROM post_flags f JOIN posts x ON x.id = f.post_id WHERE x.township_id = $1', [townshipId])) {
      const post = (who: Actor, when: Date, body: Omit<Parameters<typeof createPost>[2], 'photo'>) => step(when, async (at) => {
        const { id } = await createPost(db, who, body, at);
        await db.query('UPDATE posts SET created_at = $2 WHERE id = $1', [id, at]);
        return id;
      });
      const flag = (who: Actor, id: string, when: Date, input: Parameters<typeof flagPost>[3]) => step(when, async (at) => {
        await flagPost(db, who, id, input);
        await db.query('UPDATE post_flags SET created_at = $3 WHERE post_id = $1 AND user_id = $2', [id, who.id, at]);
      });
      const removed = await post(p.arjun, ago(6), { type: 'GIVE', title: 'Free phones, pay postage first', body: 'Transfer RM30 postage today and I will send you a phone.', location: 'Elmina Valley 3' });
      await flag(p.siti, removed, ago(6, 40), { category: 'SCAM', reason: 'Asking for money before showing anything.' });
      await flag(p.hafiz, removed, ago(6, 55), { category: 'SCAM' });
      await step(ago(5), (at) => moderatePost(db, p.staff, removed, { action: 'REMOVE', note: 'Posts may not ask neighbours for money up front.' }, at));
      await step(ago(5, 20), (at) => suspendResident(db, p.admin, p.arjun.id, { days: 90, reason: 'Asked neighbours to send money before giving an item away.' }, at));
      const selling = await post(p.hafiz, ago(2), { type: 'GIVE', title: 'Kuih raya, RM25 a tub', body: 'Homemade pineapple tarts. Message me to order.', location: 'Jalan Metafasa U16/161' });
      await flag(p.meiling, selling, ago(1), { category: 'SPAM', reason: 'This is selling, not giving away.' });
      const ladder = await post(p.siti, ago(1, 120), { type: 'LEND', title: 'Old ladder to borrow', body: 'Six steps. One step is a little loose, so please be careful.', location: 'Jalan Metafasa U16/1N' });
      await flag(p.priya, ladder, ago(0, -240), { category: 'UNSAFE', reason: 'A loose step could hurt someone.' });
      await flag(p.zainab, ladder, ago(0, -180), { category: 'UNSAFE' });
      log('Komuniti: two reported posts to review, one removed, and a suspended resident.');
    }
  });

  // --- Home services: bookings at each stage, and private reports for the office ------------------------------------
  await part('Home services', async () => {
    const listing = (company: Actor, category: string) => one<{ id: string }>(db, 'SELECT id FROM service_listings WHERE merchant_id = $1 AND category = $2 AND active', [company.merchantId, category]);
    const openBooking = (company: Actor) => none(`SELECT 1 FROM service_bookings WHERE merchant_id = $1 AND status NOT IN ('COMPLETED', 'DECLINED', 'CANCELLED')`, [company.merchantId]);
    for (const b of [
      { company: p.plumber, category: 'PLUMBING', who: p.daniel, problem: 'The kitchen tap drips all night and the cupboard below is damp.', in: 2, slot: 'MORNING', accept: false },
      { company: p.aircon, category: 'AIRCON', who: p.aisyah, problem: 'Service for three units. The one in the living room is not very cold.', in: 1, slot: 'AFTERNOON', accept: true },
      { company: p.kemas, category: 'CLEANING', who: p.siti, problem: 'Three hours of cleaning before relatives arrive for the weekend.', in: 3, slot: 'MORNING', accept: false },
    ] as const) {
      if (!(await openBooking(b.company))) continue;
      const l = await listing(b.company, b.category);
      if (!l) continue;
      const { id } = await step(ago(0, -300), (at) => createBooking(db, b.who, { listingId: l.id, problem: b.problem, preferredDate: dayFrom(b.in), preferredSlot: b.slot }, at));
      if (b.accept) {
        const worker = await one<{ id: string }>(db, 'SELECT id FROM service_workers WHERE merchant_id = $1 AND active ORDER BY full_name DESC LIMIT 1', [b.company.merchantId]);
        await step(ago(0, -240), (at) => acceptBooking(db, b.company, id, { scheduledAt: new Date(`${dayFrom(b.in)}T15:00:00+08:00`), workerId: worker?.id, note: 'We will bring gas for a top-up in case it is needed.' }, at));
      }
      log(`Home services: a ${b.accept ? 'confirmed' : 'new'} ${b.category.toLowerCase()} booking.`);
    }
    if (await none('SELECT 1 FROM service_reports WHERE township_id = $1', [townshipId])) {
      const done = (who: Actor) => one<{ id: string }>(db, `SELECT id FROM service_bookings WHERE resident_id = $1 AND status = 'COMPLETED' ORDER BY created_at DESC LIMIT 1`, [who.id]);
      const [a, b, c] = await Promise.all([done(p.priya), done(p.meiling), done(p.hafiz)]);
      if (a) {
        const r = await step(ago(10), (at) => reportBooking(db, p.priya, a.id, { category: 'PRICING', description: 'I was asked for RM20 more than the price we agreed.' }, at));
        await step(ago(9), (at) => updateServiceReport(db, p.staff, r.id, { status: 'REVIEWING', staffNote: 'We are checking the price with the company.' }, at));
        await step(ago(7), (at) => updateServiceReport(db, p.staff, r.id, { status: 'CLOSED', staffNote: 'The company agreed and returned the RM20.' }, at));
      }
      if (b) {
        const r = await step(ago(2), (at) => reportBooking(db, p.meiling, b.id, { category: 'POOR_WORK', description: 'One bedroom unit started leaking again two days after the service.' }, at));
        await step(ago(1), (at) => updateServiceReport(db, p.staff, r.id, { status: 'REVIEWING', staffNote: 'We have asked the company to come back and check it.' }, at));
      }
      if (c) await step(ago(0, -160), (at) => reportBooking(db, p.hafiz, c.id, { category: 'OTHER', description: 'The worker left an old hinge and some screws on the kitchen floor.' }, at));
      log('Home services: three reports for the township office (new, being checked and closed).');
    }
  });

  // --- Float & payments: corrections, and shops with statements -----------------------------------------------------
  await part('Float & payments', async () => {
    if (await none('SELECT 1 FROM adjustments a JOIN users u ON u.id = a.user_id WHERE u.township_id = $1', [townshipId])) {
      const ask = (who: Actor, points: number, reason: string, when: Date) => step(when, (at) => requestAdjustment(db, p.admin2, { memberCode: who.memberCode!, points, reason }, at));
      const approved = await ask(p.daniel, 50, 'Points from a kiosk drop-off did not arrive. Checked against the scale record.', ago(8));
      await step(ago(8, 90), (at) => decideAdjustment(db, p.admin, approved.id, true, at));
      const rejected = await ask(p.hafiz, 200, 'The resident says a sale was not counted.', ago(5, 60));
      await step(ago(4, 30), (at) => decideAdjustment(db, p.admin, rejected.id, false, at));
      await ask(p.meiling, 30, 'A bag of cans was weighed as paper on 1.2 kg.', ago(0, -210));
      log('Float: points corrections (one approved, one rejected, one waiting for a second admin).');
    }
    const walletOf = async (who: Actor) => (await one<{ balance: number }>(db, `SELECT balance FROM ledger_accounts WHERE user_id = $1 AND kind = 'WALLET'`, [who.id]))?.balance ?? 0;
    const buy = (shop: Actor, who: Actor, when: Date, sale: { billSen: number; redeemPoints?: number; useOffer?: boolean }) => step(when, async (at) => {
      const s = await createSale(db, shop, { memberCode: who.memberCode!, redeemPoints: 0, idempotencyKey: randomUUID(), ...sale }, at);
      if (s.status === 'PENDING') await decideSale(db, who, s.id, true, at);
    });
    if (await none('SELECT 1 FROM sales WHERE merchant_id = $1', [p.kemas.merchantId])) {
      await step(ago(14), (at) => recordMerchantDeposit(db, p.admin, p.kemas.merchantId!, { amountSen: 20_000, bankRef: 'DEMO-HS-0003-POOL' }, at));
      for (const [i, who] of [p.priya, p.siti, p.daniel, p.karyan, p.aisyah].entries()) await buy(p.kemas, who, ago(10 - i * 2, 200), { billSen: 1_800 + i * 650 });
      if (await none('SELECT 1 FROM shop_offers WHERE merchant_id = $1', [p.kemas.merchantId])) {
        await step(ago(6), (at) => createOffer(db, p.kemas, { title: 'RM4 off cleaning supplies', discountSen: 400, minSpendSen: 3_000, daysMask: 127, startMinute: 0, endMinute: 1440, monthlyBudgetSen: 20_000 }, at));
      }
      log('Kemas Home Care: a reward pool, sales and a Shop Offer.');
    }
    const unpaid: Actor[] = [];
    for (const shop of [p.kafe, p.kemas]) if (await none('SELECT 1 FROM settlements WHERE merchant_id = $1', [shop.merchantId])) unpaid.push(shop);
    if (unpaid.length) {
      const spenders = [p.priya, p.karyan, p.zainab, p.meiling, p.siti, p.daniel];
      for (const shop of unpaid) {
        for (const who of spenders) {
          if ((await walletOf(who)) < 200) continue;
          spenders.splice(spenders.indexOf(who), 1);
          await buy(shop, who, ago(2, 30), { billSen: 2_600, redeemPoints: 200 });
          break;
        }
      }
      await step(ago(0, -100), (at) => runSettlement(db, p.admin.id, at, townshipId));
      log('Shops: points spent at Kafe Seri Pagi and Kemas Home Care, and their weekly statements.');
    }
  });

  // --- People: a registration that was turned down, and an admin account waiting for HQ ----------------------------------
  await part('People', async () => {
    if (await none(`SELECT 1 FROM users WHERE township_id = $1 AND residency_status = 'REJECTED'`, [townshipId])) {
      const home = await one<{ id: string }>(db, `SELECT id FROM homes WHERE township_id = $1 AND unit_code = 'EV2-07'`, [townshipId]) ?? await one<{ id: string }>(db, 'SELECT id FROM homes WHERE township_id = $1 ORDER BY unit_code DESC LIMIT 1', [townshipId]);
      const row = await one<{ id: string }>(
        db,
        `INSERT INTO users (email, password_hash, full_name, phone, role, township_id, home_id, occupancy, residency_status, member_code, terms_version, terms_accepted_at, created_at)
         VALUES ($1, $2, 'Kelvin Ong', '+60123450311', 'RESIDENT', $3, $4, 'TENANT', 'PENDING', $5, $6, $7, $7) RETURNING id`,
        [`kelvin@${DOMAIN}`, input.passwordHash, townshipId, home!.id, randomCode(8), LEGAL.version, ago(7)],
      );
      await createAccount(db, 'WALLET', { userId: row!.id });
      await step(ago(6, 100), (at) => verifyResident(db, p.admin, row!.id, false, at, 'The name does not match the tenancy record for this home'));
      log('People: a registration that was turned down, with its reason.');
    }
    if (await none('SELECT 1 FROM account_requests')) {
      // Admin accounts need two HQ people: this one asks, hq@ decides.
      let hq2 = await actorByLogin(db, 'hq2');
      if (!hq2) {
        await db.query(`INSERT INTO users (email, password_hash, full_name, phone, role, terms_version, terms_accepted_at) VALUES ($1, $2, 'Azman Yusoff', '+60123450312', 'HQ_ADMIN', $3, $4)`, [`hq2@${DOMAIN}`, input.passwordHash, LEGAL.version, now]);
        hq2 = (await actorByLogin(db, 'hq2'))!;
      }
      await step(ago(0, -190), (at) => createUser(db, hq2, { email: `admin3@${DOMAIN}`, fullName: 'Shalini Devi', role: 'TOWNSHIP_ADMIN', townshipId }, at));
      log('People: a new admin account waiting for a second HQ admin.');
    }
  });

  // --- Smart lockers: doors staff asked to open ------------------------------------------------------------------------------
  await part('Smart lockers', async () => {
    if ((await none('SELECT 1 FROM locker_access_sessions WHERE township_id = $1', [townshipId])) && (await none('SELECT 1 FROM locker_exception_requests WHERE township_id = $1', [townshipId]))) {
      // Never the parcels of the two residents the demo collects with.
      const inside = await db.query<{ id: string; station_id: string }>(
        `SELECT id, station_id FROM locker_parcels WHERE township_id = $1 AND compartment_id IS NOT NULL AND state IN ('READY_FOR_COLLECTION', 'OVERDUE') AND home_id <> ALL($2::uuid[]) ORDER BY station_id, tracking_no`,
        [townshipId, [p.aisyah.homeId, p.daniel.homeId]],
      );
      const pair = inside.filter((x) => inside.filter((y) => y.station_id === x.station_id).length >= 2).slice(0, 2);
      const rest = inside.filter((x) => !pair.includes(x));
      if (pair.length === 2 && pair[0]!.station_id === pair[1]!.station_id) {
        await step(ago(0, -130), (at) => requestAccessSession(db, p.admin2, { stationId: pair[0]!.station_id, parcelIds: pair.map((x) => x.id), reason: 'Rain water was found behind this bank. We need to check that both parcels are dry.' }, at));
      }
      if (rest[0]) {
        const r = await step(ago(1), (at) => requestException(db, p.staff, rest[0]!.id, { kind: 'WRONG_RECIPIENT', reason: 'The resident thinks this parcel is for the house next door.' }, at));
        if (r.status === 'PENDING') await step(ago(1, 45), (at) => decideException(db, p.admin, r.id, { approve: false, note: 'The label matches this home. We asked the resident to check it first.' }, at));
      }
      if (rest[1]) await step(ago(0, -110), (at) => requestException(db, p.staff, rest[1]!.id, { kind: 'DAMAGED', reason: 'The courier called to say the box was wet when it went in.' }, at));
      log('Smart lockers: door-opening requests for a second admin to decide.');
    }
  });

  // --- Akses+: a problem that was reported, fixed and confirmed ----------------------------------------------------------------
  await part('Akses+', async () => {
    if (await none(`SELECT 1 FROM access_incidents WHERE township_id = $1 AND status = 'RESOLVED'`, [townshipId])) {
      const ops = await one<{ id: string }>(db, `SELECT id FROM access_parties WHERE township_id = $1 AND kind = 'TOWNSHIP_OPERATIONS' AND active ORDER BY created_at LIMIT 1`, [townshipId]);
      if (ops) {
        const place = await step(ago(20), (at) => createPlace(db, p.staff, { name: 'Elmina Lakeside step-free path', kind: 'STEP_FREE_ROUTE', location: 'From the lakeside car park to the playground', partyId: ops.id }, at));
        await step(ago(20, 5), () => setPlaceParty(db, p.admin, place.id, ops.id));
        const report = await step(ago(6), (at) => reportIssue(db, p.meiling, place.id, { category: 'OBSTRUCTION', description: 'A fallen sign is lying across the path. A wheelchair cannot pass.', idempotencyKey: `demo-lakeside-${place.id}` }, at));
        const incident = await one<{ id: string }>(db, 'SELECT id FROM access_incidents WHERE reference = $1', [report.reference]);
        const photo = await demoReportPhoto('Pavement along Persiaran Atmosfera, near the bus stop');
        await step(ago(6, 50), (at) => db.tx((tx) => acknowledgeIncident(tx, { kind: 'USER', actor: p.admin }, incident!.id, at)));
        await step(ago(6, 200), (at) => db.tx((tx) => submitResolution(tx, { kind: 'USER', actor: p.admin }, incident!.id, { actionTaken: 'The sign was taken away and the path was swept.', photo }, at)));
        for (const [i, who] of [p.meiling, p.zainab, p.priya].entries()) {
          const open = await one(db, `SELECT 1 FROM access_incidents WHERE id = $1 AND status <> 'RESOLVED'`, [incident!.id]);
          if (open) await step(ago(5, i * 60), (at) => confirmFix(db, who, report.reference, { answer: 'CLEAR' }, at));
        }
        log('Akses+: a blocked path that was fixed and confirmed by residents.');
      }
    }
  });

  // --- Notifications for the accounts that had none ------------------------------------------------------------------------------
  await part('Notifications for the accounts that had none', async () => {
    const news: Record<string, { title: string; body: string; link: string; category: NotificationCategory }[]> = {
      kedai: [
        { title: 'Statement ready', body: 'The float paid you for the points you accepted. Open it to see each sale.', link: '/merchant/statements', category: 'REWARDS' },
        { title: 'Your Shop Offer is live', body: 'Residents can see "RM2 off your groceries" in their wallet.', link: '/merchant/offers', category: 'REWARDS' },
      ],
      'jnt-manager': [
        { title: 'Check your couriers', body: 'Reconfirm that each courier still works for J&T Express.', link: '/courier/team', category: 'ACCOUNT' },
        { title: 'Lockers your couriers can use', body: 'Your couriers can deliver to the Elmina locker stations.', link: '/courier', category: 'PARCELS' },
      ],
      'ninjavan-manager': [{ title: 'A courier is suspended', body: 'Ahmad Zaki cannot deliver until you lift the suspension.', link: '/courier/team', category: 'ACCOUNT' }],
    };
    for (const [login, items] of Object.entries(news)) {
      const who = await actorByLogin(db, login);
      if (!who || !(await none('SELECT 1 FROM notifications WHERE user_id = $1', [who.id]))) continue;
      for (const [i, n] of items.entries()) await step(ago(i, -90), () => notify(db, [who.id], { ...n, dedupeKey: `full-demo:${login}:${i}` }));
      log(`Notifications: ${login}@ has some now.`);
    }
  });

  // --- Shop Offers that were used, and one refund ---------------------------------------------------------------------------------
  await part('Shop Offers used and a refund', async () => {
    const live = async (shop: Actor) => one<{ discount_sen: number }>(db, `SELECT discount_sen FROM shop_offers WHERE merchant_id = $1 AND status = 'ACTIVE'`, [shop.merchantId]);
    const unused = (shop: Actor) => none('SELECT 1 FROM sales WHERE merchant_id = $1 AND offer_id IS NOT NULL', [shop.merchantId]);
    /** Offer points are only ever earned by a verified action, so the resident recycles at the smart bin until they have enough. */
    const recycleFor = async (who: Actor, points: number, everyDays = 2) => {
      const bin = await one<{ id: string; last_seen_at: Date | null }>(
        db,
        `SELECT m.id, m.last_seen_at FROM kitar_machines m WHERE m.township_id = $1 AND m.status = 'ONLINE' AND m.material IS NULL
            AND NOT EXISTS (SELECT 1 FROM kitar_sessions s WHERE s.machine_id = m.id AND s.status = 'OPEN') ORDER BY m.name LIMIT 1`,
        [townshipId],
      );
      if (!bin) throw new Error('no smart recycling bin is free');
      for (let day = 18; day > 4 && (await offerBalance(db, who.id)) < points; day -= everyDays) {
        // Two rewarded drop-offs a day is the limit, and a back-dated visit counts the later ones too: skip a day that would earn nothing.
        const later = (await one<{ n: number }>(db, `SELECT count(*)::int AS n FROM xp_events WHERE user_id = $1 AND activity = 'KITAR_DROPOFF' AND created_at >= $2`, [who.id, ago(day + 1)]))!.n;
        if (later >= 2) continue;
        await step(ago(day, 15), async (at) => {
          await simulateStart(db, p.staff, bin.id, { mode: 'MEMBER_QR', memberCode: who.memberCode! }, at);
          for (const material of [...Array<'COOKING_OIL'>(7).fill('COOKING_OIL'), ...Array<'GLASS'>(4).fill('GLASS')]) await simulateItem(db, p.staff, bin.id, { material, outcome: 'ACCEPT' }, at);
          await simulateFinish(db, p.staff, bin.id, at);
        }, true);
      }
      // The visits are in the past; the bin itself was last heard from when it really was.
      await db.query('UPDATE kitar_machines SET last_seen_at = $2 WHERE id = $1', [bin.id, bin.last_seen_at]);
      if ((await offerBalance(db, who.id)) < points) throw new Error('not enough offer points were earned');
    };
    const sell = (shop: Actor, who: Actor, when: Date, sale: { billSen: number; redeemPoints?: number; useOffer?: boolean }) => step(when, async (at) => {
      const s = await createSale(db, shop, { memberCode: who.memberCode!, redeemPoints: 0, idempotencyKey: randomUUID(), ...sale }, at);
      if (s.status === 'PENDING') await decideSale(db, who, s.id, true, at);
      return s.id;
    });

    const [izzah, rajesh] = await Promise.all([actorByLogin(db, 'izzah'), actorByLogin(db, 'rajesh')]);
    if (!izzah || !rajesh) return;

    // Kedai: two offers used, points accepted and one sale refunded, all since its last payment, then the next statement.
    const kedaiOffer = await live(p.kedai);
    if (kedaiOffer && (await unused(p.kedai))) {
      const lastPaid = (await one<{ at: Date | null }>(db, 'SELECT max(created_at) AS at FROM settlements WHERE merchant_id = $1', [p.kedai.merchantId]))?.at;
      const from = Math.max(ago(3).getTime(), lastPaid?.getTime() ?? 0);
      const to = ago(0, -60).getTime();
      if (to - from > 60 * MIN) {
        // Shop hours over the last three days; if the shop was paid more recently than that, spread over the time since.
        const hours = [[-3, '11:20'], [-2, '13:10'], [-2, '17:40'], [-1, '10:15'], [-1, '10:50']] as const;
        const planned = hours.map(([day, time]) => new Date(`${dayFrom(day)}T${time}:00+08:00`));
        const fits = planned[0]!.getTime() > (lastPaid?.getTime() ?? 0);
        const moment = (i: number) => (fits ? planned[i]! : new Date(from + ((to - from) * (i + 1)) / 6));
        await recycleFor(p.siti, kedaiOffer.discount_sen, 1);
        await recycleFor(izzah, kedaiOffer.discount_sen);
        await sell(p.kedai, p.siti, moment(0), { billSen: 2_450, useOffer: true });
        await sell(p.kedai, p.arjun, moment(1), { billSen: 2_600, redeemPoints: 300 });
        await sell(p.kedai, izzah, moment(2), { billSen: 3_180, useOffer: true });
        const returned = await sell(p.kedai, p.meiling, moment(3), { billSen: 1_800, redeemPoints: 200 });
        await step(moment(4), (at) => refundSale(db, p.kedai, returned, at));
        await step(new Date(to), (at) => runSettlement(db, p.admin.id, at, townshipId));
        log('Kedai Runcit Mesra: two Shop Offers used, one refund, and a statement that shows them.');
      }
    }

    // Kafe: its offer runs on weekday afternoons, so the sale is on the latest one that has passed.
    const kafeOffer = await live(p.kafe);
    if (kafeOffer && (await unused(p.kafe))) {
      let when = new Date(`${dayFrom(0)}T15:30:00+08:00`);
      while (when.getTime() > now.getTime() - 60 * MIN || [0, 6].includes(when.getUTCDay())) when = new Date(when.getTime() - DAY);
      await recycleFor(rajesh, kafeOffer.discount_sen);
      await sell(p.kafe, rajesh, when, { billSen: 2_850, useOffer: true });
      log('Kafe Seri Pagi: a Shop Offer used.');
    }
  });

  // --- Demo messages that quote figures: always the ones in the records -----------------------------------------------------------
  await part('Demo messages match the records', async () => {
    const say = async (who: Actor, key: string, title: string, body: string) =>
      (await db.query(`UPDATE notifications SET title = $3, body = $4 WHERE user_id = $1 AND dedupe_key LIKE $2 AND (title <> $3 OR body <> $4) RETURNING id`, [who.id, `showcase:v1:${key}:%`, title, body])).length;
    const rm = (sen: number) => `RM${(sen / 100).toFixed(2)}`;
    let changed = 0;
    for (const [who, login] of [[p.aisyah, 'aisyah'], [p.daniel, 'daniel']] as const) {
      const sale = await one<{ name: string; bill_sen: number; points_earned: number }>(
        db,
        `SELECT m.name, s.bill_sen, s.points_earned FROM sales s JOIN merchants m ON m.id = s.merchant_id
          WHERE s.user_id = $1 AND s.status = 'COMPLETED' AND s.points_earned > 0 AND s.redeem_points = 0 ORDER BY s.completed_at DESC, s.id LIMIT 1`,
        [who.id],
      );
      if (sale) changed += await say(who, `${login}:4`, `Points earned at ${sale.name}`, `You earned ${sale.points_earned} points on a ${rm(sale.bill_sen)} sale. 100 points are worth RM1 at any township shop.`);
      changed += await say(who, `${login}:0`, 'Kitar drop-off weighed', 'Your recycling was weighed at the kiosk. Open Kitar to see the weight and what you earned.');
      const xp = (await one<{ xp_total: number }>(db, 'SELECT xp_total FROM users WHERE id = $1', [who.id]))!.xp_total;
      changed += await say(who, `${login}:5`, `You reached Level ${levelFor(xp).level}`, 'Your Impact XP grew from recycling and walking. Keep it up.');
    }
    changed += await say(p.daniel, 'daniel-gerak:0', 'Your weekly Gerak summary', 'Open Gerak to see your distance and the township loops you finished.');
    const paid = await one<{ amount_sen: number }>(db, 'SELECT amount_sen FROM settlements WHERE merchant_id = $1 ORDER BY created_at DESC LIMIT 1', [p.kafe.merchantId]);
    if (paid) changed += await say(p.kafe, 'kafe:0', 'Statement ready', `The float paid you ${rm(paid.amount_sen)} for the points you accepted.`);
    changed += await say(p.kafe, 'kafe:1', 'Your Shop Offer is live', 'Residents can see your offer in their wallet. A success fee applies only when someone uses it.');
    // Older seeds announced loops nobody had finished, with a made-up XP figure.
    changed += (await db.query(
      `UPDATE notifications SET title = replace(title, 'Loop completed: ', 'Try this loop: '), body = 'Finish every checkpoint in one day to complete the loop and earn Impact XP.'
        WHERE dedupe_key LIKE 'gerak-loop:%:showcase:v1:%' AND title LIKE 'Loop completed: %' RETURNING id`,
    )).length;
    if (changed) log(`Notifications: ${changed} message(s) now quote the real figures.`);
  });
}
