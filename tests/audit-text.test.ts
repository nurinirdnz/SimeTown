import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditEntityLabel, describeAudit } from '@/components/features/audit-text';
import { translateMessage } from '@/lib/i18n-core';
import { RULE_ENTITIES, AREA_ENTITIES } from '@/shared/audit';

const ID = '1f0d6003-96f6-4d3a-a2c6-d684469fdcce';
const en = (s: string) => s;
const ms = (s: string) => translateMessage('ms', s);
const say = (action: string, detail: Record<string, unknown>, t = en) => describeAudit({ action, subject: null, detail }, t);

/** One of every shape the app records (see the audit() calls in src/server/modules). */
const SAMPLES: [string, Record<string, unknown>][] = [
  ['ACCESS_POLICY_CHANGED', { changes: {} }],
  ['ACCESS_POLICY_CHANGED', { changes: { defaultPartyId: ID, corroboration: 3, verifyHours: 24, disputeDays: 7, misinformation: 3, targets: { HIGH: { ack: 60, resolve: 1440 } }, confirmations: { LOW: 1 }, recurring: { incidents: 3, days: 30 }, photoRequired: ['DAMAGED'], inspectionDays: { LIFT: 30 } } }],
  ['ACCESS_RULE_SAVED', { category: 'OBSTRUCTION', placeKind: 'LIFT', target: 'PARTY', partyId: ID, priority: 'HIGH' }],
  ['ACCESS_PARTY_CREATED', { kind: 'TOWNSHIP_OPERATIONS', name: 'SDP Operations', contact: 'Township office', integration: 'IN_APP' }],
  ['ACCESS_PARTY_UPDATED', { addMember: ID }], ['ACCESS_PARTY_UPDATED', { removeMember: ID }], ['ACCESS_PARTY_UPDATED', { active: false, simulateFailures: 2 }],
  ['ACCESS_PLACE_CREATED', { kind: 'STEP_FREE_ROUTE', name: 'Lake path' }], ['ACCESS_PLACE_INSPECTED', { outcome: 'VERIFIED' }], ['ACCESS_PLACE_PARTY_SET', { partyId: ID }],
  ['ACCESS_PROVIDER_SIMULATED', { type: 'ACKNOWLEDGED', telemetry: true }],
  ['SETTINGS_CHANGED', { source: '015_home_offer_points_1000.sql', offer_points_monthly_home: { from: 800, to: 1000 }, platform_fee_bps: { from: 100, to: 150 } }],
  ['INCIDENT_POLICY_SAVED', { targets: { NORMAL: { assign: 240, resolve: 2880 } }, workday_start: 9, workday_end: 18, workdays: [1, 2, 5], holidays: ['2027-01-01'], dispute_days: 7 }],
  ['LOCKER_POLICY_SAVED', { first_reminder_hours: 24, final_reminder_hours: 48, relocate_after_hours: 72, overflow_collect_days: 7, counter_call_after_days: 10, quiet_from_hour: 22, quiet_to_hour: 7, exceptions_need_second_approval: true, fee_enabled: false, extensions_enabled: false, extension_hours: 24, max_extensions: 1, door_reminder_hours: 48 }],
  ['COURIER_INTEGRATION_CHANGED', { idpMode: 'SIMULATED', authMethod: 'FEDERATED', providerMode: 'SIMULATED', trackingPattern: 'SPXSIM[0-9]{8}', canConfirmAssignment: true, requireMfa: true, webhookSecretEnv: 'COURIER_X' }],
  ['COURIER_COMPANY_TERMS_CHANGED', { status: 'ACTIVE', agreementRef: 'DEMO-JNT-2026', minAssurance: 'MEDIUM', verifiedNote: 'Demo', allowFallback: true, agreementUntil: '2027-06-27' }],
  ['COURIER_COMPANY_STATIONS', { stations: [ID, ID] }], ['COURIER_REPRESENTATIVE_ADDED', { companyId: ID }], ['COURIER_INVITED_BY_COMPANY', { companyId: ID, employeeRef: 'JT-1002' }],
  ['LOCKER_ACCESS_SESSION_REQUESTED', { reason: 'Rain', parcelIds: [ID, ID], stationId: ID }], ['LOCKER_ACCESS_SESSION_APPROVED', { note: 'Yes', expiresAt: '2026-12-29T13:23:11.333Z' }],
  ['LOCKER_ACCESS_SESSION_DOOR_OPENED', { itemId: ID, parcelId: ID, commandId: ID }], ['LOCKER_EXCEPTION_REQUESTED', { kind: 'WRONG_RECIPIENT', reason: 'Next door' }],
  ['LOCKER_STATION_ADDED', { name: 'Locker A', adapter: 'SIMULATED', compartments: 24 }], ['LOCKER_STATION_STATUS', { from: 'ACTIVE', to: 'MAINTENANCE' }], ['LOCKER_DOOR_RELEASED', { home: ID }],
  ['OVERFLOW_UPDATED', { openFromHour: 8, openToHour: 22, capacity: 100, instructions: 'Ask the guard' }], ['PARCEL_EXCEPTION_RESOLVED', { outcome: 'RETURNED', note: 'ok' }],
  ['FLOOD_STATUS', { from: 'NORMAL', to: 'WARNING', decision: 'TWO_SIGNALS', levelPct: 79 }], ['FLOOD_STATUS', { from: 'WARNING', to: 'DANGER', decision: 'ESCALATED', levelPct: 92 }],
  ['FLOOD_STATUS', { from: 'NORMAL', to: 'WARNING', decision: 'ONE_SIGNAL', levelPct: 79 }], ['FLOOD_STATUS', { from: 'DANGER', to: 'NORMAL', decision: 'OFFICER', levelPct: null }],
  ['FLOOD_EVENT_REVIEWED', { eventId: ID, falseAlarm: true, before: null }], ['FLOOD_HELP_ASSIGNED', { eventId: ID, taskId: ID, assignedTo: ID }], ['FLOOD_DRAFT_CANCELLED', { level: 'WARNING', reason: 'x' }],
  ['FLOOD_SENSOR_REGISTERED', { code: 'EG-1', zoneId: ID, simulated: true }], ['FLOOD_SENSOR_CALIBRATED', { from: { baseCm: 200, overflowCm: 40 }, to: { baseCm: 210, overflowCm: 40 } }],
  ['FLOOD_SENSOR_THRESHOLDS', { from: { riseCm10min: 10, lowBatteryPct: 20 }, to: { riseCm10min: 15, lowBatteryPct: 15 } }], ['FLOOD_SENSOR_MAINTENANCE', { ticketClosed: true }], ['FLOOD_SENSOR_SIMULATED', { action: 'LOW_BATTERY' }],
  ['COLLECTION_WEIGHT_ACCEPTED', { weightG: 120000, countedG: 100000, evidence: 'OWN_PASS' }], ['COLLECTION_MISSED', { by: 'recycling job', day: '2026-12-27' }], ['COLLECTION_REVIEWED', { decision: 'ACCEPT', reason: 'x', weightG: 1500 }],
  ['KITAR_TEST_ENTRY', { dropoffIds: [ID], labelled: false, machineId: ID, material: 'PLASTIC', weightG: 500, xp: 10, points: 0, offerPoints: 0, skipped: null }], ['MACHINE_MATERIAL', { from: 'PLASTIC', to: null }], ['MACHINE_STATUS', { from: 'ONLINE', to: 'OFFLINE' }],
  ['OFFER_CREATED', { title: 'RM3 off', daysMask: 31, startMinute: 840, endMinute: 1080, discountSen: 300, minSpendSen: 2000, monthlyBudgetSen: 40000 }],
  ['MERCHANT_KIND', { kind: 'SERVICES' }], ['MERCHANT_TRADES', { trades: ['PLUMBING', 'REPAIRS'] }], ['TRADE_APPROVED', { category: 'AIRCON' }],
  ['INCIDENT_ASSIGNED', { from: null, to: ID, reason: 'On duty' }], ['INCIDENT_RESOLVED', { category: 'RECORDS_CONFIRMED' }], ['HOME_CHANGED', { from: ID, to: ID, occupancy: 'OWNER' }],
  ['ISSUE_PUBLIC', { people: 5, threshold: 5 }], ['ISSUE_PHOTO', { from: { photoReportId: ID, photoHidden: false }, to: { photoReportId: ID, photoHidden: true } }], ['ISSUE_TITLE', { from: { title: 'A', titleMs: 'B' }, to: { title: 'C', titleMs: 'B' } }],
  ['REPORT_ASSIGNED', { assignedTo: 'Drainage contractor', targetDate: '2027-01-01' }], ['REPORT_STATUS', { from: 'NEW', to: 'RESOLVED' }], ['AI_OVERRIDE', { suggested: { category: 'WASTE', urgency: 'LOW' }, set: { category: 'DRAINAGE', urgency: 'HIGH' } }],
  ['AI_OVERRIDE', { suggested: { category: null, urgency: null }, set: { category: 'DRAINAGE', urgency: 'HIGH' } }],
  ['SPONSOR_TIER_SET', { tier: 'GREEN_CHAMPION', feeSen: 6000000, bankRef: 'DEMO-TIER' }], ['CAMPAIGN_FUNDED', { poolSen: 1, feeSen: 1, costsSen: 1, bankRef: 'X' }], ['KOMUNITI_SUSPENDED', { days: 90, reason: 'x' }],
  ['POST_REMOVED', { reports: 2, note: 'x' }], ['LOOP_HIDDEN', { name: 'Loop', reason: 'x', at: '2026-12-29T13:23:11.333Z' }], ['USER_CREATED', { role: 'GUARD' }], ['ACCOUNT_REQUEST_APPROVED', { kind: 'NEW_ADMIN' }],
];

describe('audit trail wording', () => {
  it('never shows code: no JSON, database ids, file names or code words', () => {
    for (const [action, detail] of SAMPLES) {
      for (const t of [en, ms]) {
        const text = say(action, detail, t).replace(/DEMO-[A-Z0-9-]+|JT-\d+|EG-1/g, '');
        expect(text, `${action}: ${text}`).not.toMatch(/[{}[\]"]|undefined|null|NaN|\.sql|[0-9a-f]{8}-[0-9a-f]{4}|[A-Z]{2,}_[A-Z]|[a-z][A-Z][a-z]/);
      }
    }
  });

  it('says plainly what changed', () => {
    expect(say('ACCESS_POLICY_CHANGED', { changes: {} })).toBe('Saved with no changes');
    expect(say('ACCESS_POLICY_CHANGED', { changes: { defaultPartyId: ID } })).toBe('Default team: Updated');
    expect(say('FLOOD_STATUS', { from: 'NORMAL', to: 'WARNING', decision: 'TWO_SIGNALS', levelPct: 79 })).toBe('Normal → Warning · Water level: 79% · two signals agreed, sent automatically');
    expect(say('FLOOD_SENSOR_THRESHOLDS', { from: { riseCm10min: 10, lowBatteryPct: 20 }, to: { riseCm10min: 10, lowBatteryPct: 15 } })).toBe('Low battery: 20% → 15%');
    expect(say('OFFER_CREATED', { daysMask: 31, startMinute: 840, endMinute: 1080, discountSen: 300 })).toBe('2:00 pm – 6:00 pm · Days: Mon, Tue, Wed, Thu, Fri · Discount: RM3.00');
    expect(say('OFFER_CREATED', { daysMask: 127, startMinute: 0, endMinute: 1440 })).toBe('All day · Days: Every day');
    expect(say('COLLECTION_WEIGHT_ACCEPTED', { weightG: 120000, countedG: 100000, evidence: 'OWN_PASS' })).toBe('Weight: 120 kg · Counted weight: 100 kg · Proof: Their own gate pass');
    expect(say('COURIER_APPROVED', { stations: [ID, ID, ID] })).toBe('Stations: 3');
    // Text a person typed stays exactly as they typed it, even in capitals.
    expect(say('PARCEL_RETURNED', { reason: 'WRONG' }, ms)).toBe('Sebab: WRONG');
  });

  it('has Malay for every label, action and item kind', () => {
    const missing = new Set<string>();
    const same = new Set(['Status', 'Normal', 'SOS', 'Plan', 'min', 'XP', 'Peneraju']);
    const t = (s: string) => {
      const out = ms(s);
      if (out === s && /[A-Za-z]{2}/.test(s) && !same.has(s) && !/^\d+ (min|h|Jan|Apr|Jun|Sep|Nov)/.test(s)) missing.add(s);
      return out;
    };
    for (const [action, detail] of SAMPLES) say(action, detail, t);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(path.join(dir, f.name)) : [path.join(dir, f.name)]));
    for (const file of walk('src/server/modules')) {
      for (const line of readFileSync(file, 'utf8').split('\n').filter((l) => /\baudit\(/.test(l))) {
        for (const m of line.split(/, \{/)[0]!.matchAll(/'([A-Z]+(?:_[A-Z]+)+)'/g)) if (m[1] !== 'STAFF_ON_BEHALF') t(auditActionLabel(m[1]!));
      }
    }
    for (const entity of [...RULE_ENTITIES, ...Object.values(AREA_ENTITIES).flat()]) t(auditEntityLabel(entity));
    expect([...missing]).toEqual([]);
  });
});
