import { STATUS_LABELS, URGENCY_LABELS } from '@/components/features/report-bits';
import { formatDate, formatDateTime, formatDuration, formatKg } from '@/lib/format';
import { ACCESS_CATEGORY_INFO, PARTY_KIND_LABELS } from '@/shared/akses';
import { formatPoints, formatRM, MATERIAL_INFO, MERCHANT_KIND_LABELS, PLACE_KIND_LABELS, REPORT_CATEGORY_LABELS, ROLE_LABELS, SERVICE_CATEGORY_LABELS, SPONSOR_TIER_INFO } from '@/shared/domain';
import { RESOLUTION_LABELS } from '@/shared/incidents';

/**
 * The audit trail in plain words. Entries are stored as data (codes, ids, amounts in sen); this turns
 * one into a sentence a person can read. Nothing is ever printed as raw JSON: unknown codes become
 * words, database ids are left out, and an empty change says so.
 */

type Translator = (text: string) => string;
type Detail = Record<string, unknown>;
export interface AuditEntryText {
  action: string;
  subject: string | null;
  detail: Detail;
}

/** Turns SOME_ACTION into "Some action". */
const words = (code: string) => code.charAt(0).toUpperCase() + code.slice(1).toLowerCase().replaceAll('_', ' ');
/** Turns amountSen into "Amount sen". */
const keyWords = (key: string) => words(key.replace(/([a-z])([A-Z])/g, '$1_$2'));

const ACTION_LABELS: Record<string, string> = {
  AI_OVERRIDE: 'AI suggestion corrected',
  REPORT_STATUS: 'Report status changed',
  FLOOD_STATUS: 'Flood status changed',
  SETTINGS_CHANGED: 'Programme rules changed',
  FLOAT_CHECK_FAILED: 'Float check failed',
  ADMIN_ACCOUNT_REQUESTED: 'Admin account requested',
  PASSWORD_RESET_REQUESTED: 'New password link requested',
  INVITE_ISSUED: 'Set-password link issued',
  ACCOUNT_DISABLED: 'Account disabled',
  ACCOUNT_ENABLED: 'Account enabled',
  SOS_RAISED: 'SOS raised',
  SOS_CLOSED: 'SOS closed',
  SOS_ACKNOWLEDGED: 'SOS acknowledged',
  ACCESS_PLACE_PARTY_SET: 'Team chosen for a place',
  ACCESS_PARTY_CREATED: 'Akses+ team added',
  ACCESS_PARTY_UPDATED: 'Akses+ team changed',
  ADJUSTMENT_REQUESTED: 'Points correction requested',
  ADJUSTMENT_APPROVED: 'Points correction approved',
  ADJUSTMENT_REJECTED: 'Points correction rejected',
  ASSISTANT_HANDOFF_ANSWERED: 'Assistant question answered',
  SERVICE_REPORT_STATUS: 'Service report status changed',
  LOCKER_EXCEPTION_REQUESTED: 'Locker request made',
  LOCKER_EXCEPTION_APPROVED: 'Locker request approved',
  LOCKER_EXCEPTION_REJECTED: 'Locker request rejected',
  LOCKER_ACCESS_SESSION_REQUESTED: 'Locker doors requested',
  LOCKER_ACCESS_SESSION_APPROVED: 'Locker doors approved',
  LOCKER_ACCESS_SESSION_REJECTED: 'Locker doors rejected',
  LOCKER_ACCESS_SESSION_DOOR_OPENED: 'Locker door opened for a check',
  LOCKER_ACCESS_SESSION_PARCEL_CONFIRMED: 'Parcel checked',
  ACCESS_FIX_VERIFIED: 'Fix checked and accepted',
  ACCESS_FIX_REJECTED: 'Fix checked and not accepted',
  COLLECTION_NO_GATE_RECORD: 'Collection has no gate record',
  COLLECTION_DISPUTE_NO_GATE_RECORD: 'Collection questioned, no gate record',
  COLLECTION_WEIGHT_WAITING: 'Collection weight waiting for a check',
  COLLECTION_CLOSED_UNWEIGHED: 'Collection closed without a weight',
  POST_PHOTO_HELD: 'Post photo held for a check',
  ISSUE_PUBLIC: 'Issue made public',
  ISSUE_PHOTO: 'Issue photo changed',
  ISSUE_TITLE: 'Issue title changed',
  MERCHANT_KIND: 'Shop type changed',
  MERCHANT_TRADES: 'Services offered changed',
  LOCKER_PARCEL_NOTE: 'Note added to a parcel',
  PARCEL_NOTE: 'Note added to a parcel',
  OVERFLOW_ADDED: 'Parcel counter added',
  OVERFLOW_UPDATED: 'Parcel counter changed',
  OVERFLOW_REOPENED: 'Parcel counter reopened',
  OVERFLOW_CLOSED: 'Parcel counter closed',
  ACCESS_ACK_ON_BEHALF: 'Problem accepted for the team',
  ACCESS_RESOLUTION_ON_BEHALF: 'Fix recorded for the team',
};
export const auditActionLabel = (action: string) => ACTION_LABELS[action] ?? words(action);

const ENTITY_LABELS: Record<string, string> = {
  merchant: 'Shop',
  user: 'Account',
  program_settings: 'Programme rules',
  community_pool: 'Community pool',
  float: 'Reward float',
  account_request: 'Account request',
  guard_sos: 'SOS',
  adjustment: 'Points correction',
  access_party: 'Akses+ team',
  access_policy: 'Akses+ rules',
  access_routing_rule: 'Akses+ rule',
  access_incident: 'Akses+ problem',
  incident_policy: 'Incident rules',
  collection_policy: 'Parcel collection rules',
  incident: 'Case',
  assistant_handoff: 'Assistant question',
  overflow_location: 'Parcel counter',
  locker_access_session: 'Locker door request',
  locker_exception: 'Locker request',
  locker_compartment: 'Locker door',
  kitar_dropoff: 'Recycling drop-off',
  report_issue: 'Township issue',
};
export const auditEntityLabel = (entity: string) => ENTITY_LABELS[entity] ?? words(entity);

const KEY_LABELS: Record<string, string> = {
  offer_points_monthly_home: 'Shop Offer points per home each month',
  platform_fee_bps: 'Platform fee',
  first_reminder_hours: 'First reminder after',
  final_reminder_hours: 'Final reminder after',
  door_reminder_hours: 'Door reminder after',
  relocate_after_hours: 'Move to the counter after',
  quiet_from_hour: 'Quiet hours from',
  quiet_to_hour: 'Quiet hours until',
  extension_hours: 'Extra time',
  max_extensions: 'Most extra times',
  trackingPattern: 'Tracking number format',
  webhookSecretEnv: 'Update signing key',
  providerSecretEnv: 'Connection key',
  idpClientSecretEnv: 'Sign-in key',
  placeKind: 'Kind of place',
  target: 'Goes to',
  action: 'Test',
  xp: 'XP',
  offerPoints: 'Shop Offer points',
  trades: 'Services',
  bankRef: 'Bank reference',
  registrationNo: 'Registration number',
  employeeRef: 'Staff number',
  agreementRef: 'Agreement reference',
  agreementUntil: 'Agreement ends',
  verifiedNote: 'Checked',
  minAssurance: 'Lowest sign-in level',
  allowFallback: 'Backup sign-in allowed',
  authMethod: 'Courier sign-in',
  idpMode: 'Sign-in service',
  providerMode: 'Courier connection',
  canConfirmAssignment: 'Confirms the assigned courier',
  requireMfa: 'Two-step sign-in needed',
  defaultPartyId: 'Default team',
  addMember: 'Team member added',
  removeMember: 'Team member removed',
  parcelIds: 'Parcels',
  countedG: 'Counted weight',
  weightG: 'Weight',
  evidence: 'Proof',
  assignedTo: 'Assigned to',
  targetDate: 'Target date',
  integration: 'Connected through',
  adapter: 'Connected through',
  simulateFailures: 'Test failures',
  telemetry: 'With sensor readings',
  threshold: 'Reports needed',
  people: 'Residents who reported it',
  reports: 'Times reported',
  flags: 'Times reported',
  baseCm: 'Empty distance',
  overflowCm: 'Overflow distance',
  riseCm10min: 'Rise in 10 minutes',
  lowBatteryPct: 'Low battery',
  ticketClosed: 'Repair closed',
  photoHidden: 'Photo hidden',
  titleMs: 'Title in Malay',
  expiresAt: 'Ends',
  at: 'Changed on',
  ack: 'Accept within',
  assign: 'Accept within',
  resolve: 'Fix within',
  corroboration: 'Residents who confirm a problem',
  misinformation: 'Residents who question a listing',
  verifyHours: 'Wait for confirmation',
  disputeDays: 'Time to say it is back',
  dispute_days: 'Time to say it is back',
  photoRequired: 'Photo needed for',
  inspectionDays: 'Days between inspections',
  recurring: 'Repeated problem',
  confirmations: 'Confirmations needed',
  targets: 'Time targets',
  workday_start: 'Office opens',
  workday_end: 'Office closes',
  workdays: 'Working days',
  exceptions_need_second_approval: 'Second approval needed',
  counter_call_after_days: 'Guard calls after',
  overflow_collect_days: 'Collect from the counter within',
  extensions_enabled: 'Extra time offered',
  fee_enabled: 'Late fee charged',
  days: 'For',
  daysMask: 'Days',
  startMinute: 'Starts',
  endMinute: 'Ends',
  openFromHour: 'Opens',
  openToHour: 'Closes',
};
const keyLabel = (key: string) => KEY_LABELS[key] ?? keyWords(key.replace(/(Sen|_sen|_bps|_pct|Pct|Cm|_hours|_hour|_days)$/, ''));

/** Codes a person knows by another name. Keyed by field, because one code can mean different things. */
const label = <K extends string>(info: Record<K, { label: string }>) => Object.fromEntries(Object.entries<{ label: string }>(info).map(([k, v]) => [k, v.label]));
const CODES: Record<string, Record<string, string>> = {
  role: ROLE_LABELS,
  tier: label(SPONSOR_TIER_INFO),
  trades: SERVICE_CATEGORY_LABELS,
  material: label(MATERIAL_INFO),
  placeKind: PLACE_KIND_LABELS,
  photoRequired: label(ACCESS_CATEGORY_INFO),
  category: { ...label(ACCESS_CATEGORY_INFO), ...SERVICE_CATEGORY_LABELS, ...RESOLUTION_LABELS },
  kind: { ...PLACE_KIND_LABELS, ...PARTY_KIND_LABELS, ...MERCHANT_KIND_LABELS },
  inspectionDays: PLACE_KIND_LABELS,
  evidence: { OWN_PASS: 'Their own gate pass', SAME_DAY_VISIT: 'A visit on the same day' },
  authMethod: { MANUAL: 'Checked by staff', COMPANY_MANAGED: 'Managed by the company', FEDERATED: 'Through the company account' },
  integration: { IN_APP: 'The app', SIMULATED: 'Simulated' },
  target: { PLACE: 'Whoever runs the place', PARTY: 'A chosen team' },
};
const FLOOD_DECISIONS: Record<string, string> = {
  TWO_SIGNALS: 'two signals agreed, sent automatically',
  ONE_SIGNAL: 'one signal, sent by staff',
  ESCALATED: 'raised automatically, nobody answered in time',
  OFFICER: 'set by staff',
};
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A person wrote these: they are shown exactly as recorded, never translated or turned into words. */
const FREE_TEXT = new Set(['reason', 'note', 'name', 'title', 'titleMs', 'bankRef', 'registrationNo', 'employeeRef', 'agreementRef', 'verifiedNote', 'contact', 'instructions', 'code', 'assignedTo', 'issues', 'version', 'termsVersion']);
/** Technical details that say nothing to a reader: how it is wired, and who ran it (already in "Who"). */
const HIDDEN = new Set(['by', 'subject', 'labelled', 'skipped', 'home', 'dropoffIds', 'providerUrl', 'idpIssuer', 'idpClientId', 'step', 'townshipId']);
const SET_ONLY = /^(trackingPattern|.*SecretEnv)$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;
const isObject = (v: unknown): v is Detail => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isId = (v: unknown) => typeof v === 'string' && UUID.test(v);
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || (isObject(v) && Object.keys(v).length === 0);
const clock = (minutes: number) => `${((Math.floor(minutes / 60) + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${Math.floor(minutes / 60) % 24 >= 12 ? 'pm' : 'am'}`;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function numberText(key: string, n: number, t: Translator): string {
  if (/(Sen|_sen)$/.test(key)) return formatRM(n);
  if (key.endsWith('_bps')) return `${n / 100}%`;
  if (/(Pct|_pct)$/.test(key)) return `${n}%`;
  if (/^(weight|counted)G$/.test(key)) return formatKg(n);
  if (/Cm(10min)?$/.test(key)) return `${n} cm`;
  if (/Minute$/.test(key)) return clock(n);
  if (/Hour$|_hour$|^workday_/.test(key)) return clock(n * 60);
  if (/^(ack|assign|resolve)$/.test(key)) return t(formatDuration(n));
  if (/(Hours|_hours)$/.test(key)) return t(count(n, 'hour', 'hours'));
  if (/(^days|Days|_days)$/.test(key)) return t(count(n, 'day', 'days'));
  if (/^daysMask$/.test(key)) return n === 127 ? t('Every day') : WEEKDAYS.filter((_, i) => n & (1 << i)).map(t).join(', ');
  if (key === 'points') return `${n > 0 ? '+' : ''}${formatPoints(n)}`;
  return formatPoints(n);
}

/** One value, in the words a person would use: money in RM, rates in %, codes as words. */
function valueText(key: string, value: unknown, t: Translator): string {
  if (isEmpty(value)) return '–';
  if (SET_ONLY.test(key) || isId(value)) return t('Updated');
  if (typeof value === 'number') return key === 'workdays' ? t(WEEKDAYS[(value + 6) % 7]!) : numberText(key, value, t);
  if (typeof value === 'boolean') return t(value ? 'Yes' : 'No');
  if (typeof value === 'string') {
    if (FREE_TEXT.has(key)) return value;
    const known = CODES[key];
    if (known && Object.hasOwn(known, value)) return t(known[value]!);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return t(formatDate(value));
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return t(formatDateTime(value));
    return CODE.test(value) ? t(words(value)) : value;
  }
  if (Array.isArray(value)) return value.every(isId) ? String(value.length) : value.map((item) => valueText(key, item, t)).join('; ');
  const group = value as Detail;
  if ('from' in group && 'to' in group && !isId(group.from) && !isId(group.to)) return `${valueText(key, group.from, t)} → ${valueText(key, group.to, t)}`;
  // A group of settings: "Lift: 30 days, Ramp: 90 days".
  return Object.entries(group)
    .filter(([, v]) => !isEmpty(v))
    .map(([k, v]) => {
      const byCode = CODE.test(k);
      const name = byCode ? CODES[key]?.[k] ?? words(k) : keyLabel(k);
      const text = valueText(byCode ? key : k, v, t);
      return isObject(v) ? `${t(name)} (${text})` : `${t(name)}: ${text}`;
    })
    .join(', ');
}

/** "Label: value" for each field worth reading. Ids are left out, unless the change itself is the point. */
function fields(d: Detail, t: Translator, showIds = false): string[] {
  return Object.entries(d)
    .filter(([key, v]) => !HIDDEN.has(key) && !isEmpty(v) && (showIds || !isId(v)))
    .map(([key, v]) => `${t(keyLabel(key))}: ${valueText(key, v, t)}`);
}

const reportLabel = (value: unknown, t: Translator) => {
  const v = (value ?? {}) as { category?: keyof typeof REPORT_CATEGORY_LABELS; urgency?: keyof typeof URGENCY_LABELS };
  return v.category && v.urgency ? `${t(REPORT_CATEGORY_LABELS[v.category])}, ${t(`${URGENCY_LABELS[v.urgency]} urgency`)}` : t('nothing');
};

export function describeAudit(e: AuditEntryText, t: Translator): string {
  const d = e.detail ?? {};
  const statusText = (v: unknown) => t(STATUS_LABELS[v as keyof typeof STATUS_LABELS] ?? words(String(v ?? '')));
  switch (e.action) {
    case 'REPORT_STATUS':
      return `${statusText(d.from)} → ${statusText(d.to)}`;
    case 'AI_OVERRIDE':
      return t(`AI suggested ${reportLabel(d.suggested, t)} · staff set ${reportLabel(d.set, t)}`);
    case 'FLOOD_STATUS': {
      const how = d.source === 'SENSOR' ? 'from sensor' : FLOOD_DECISIONS[String(d.decision)] ?? 'set by staff';
      return [`${valueText('status', d.from, t)} → ${valueText('status', d.to, t)}`, ...(typeof d.levelPct === 'number' ? [`${t('Water level')}: ${d.levelPct}%`] : []), t(how)].join(' · ');
    }
    case 'ACCESS_POLICY_CHANGED':
      return fields((d.changes ?? {}) as Detail, t, true).join(' · ') || t('Saved with no changes');
    case 'COURIER_REPRESENTATIVE_ADDED':
    case 'COURIER_REPRESENTATIVE_REMOVED':
      return '–';
  }

  const { from, to, source, ...rest } = d;
  const parts: string[] = [];
  if (typeof source === 'string' && source.endsWith('.sql')) parts.push(t('Set by a system update'));
  else if (!isEmpty(source)) rest.source = source;
  if (isObject(from) && isObject(to)) {
    // Only what is different: "Low battery: 20% → 15%".
    const changed = Object.keys(to).filter((key) => JSON.stringify(from[key] ?? null) !== JSON.stringify(to[key] ?? null) && !isId(to[key]) && !isId(from[key]));
    parts.push(...changed.map((key) => `${t(keyLabel(key))}: ${valueText(key, from[key], t)} → ${valueText(key, to[key], t)}`));
    if (changed.length === 0) parts.push(t(Object.values(to).some(isId) ? 'Updated' : 'Saved with no changes'));
  } else if (!isEmpty(to) && !isId(to) && !isId(from)) {
    const key = e.action === 'MACHINE_MATERIAL' ? 'material' : 'status';
    parts.push(`${valueText(key, from, t)} → ${valueText(key, to, t)}`);
  }
  if (typeof rest.startMinute === 'number' && typeof rest.endMinute === 'number') {
    const { startMinute, endMinute } = rest;
    delete rest.startMinute;
    delete rest.endMinute;
    parts.push(startMinute === 0 && endMinute === 1440 ? t('All day') : `${clock(startMinute as number)} – ${clock(endMinute as number)}`);
  }
  // The name is already shown in the "On" column.
  if (rest.name === e.subject) delete rest.name;
  if (rest.title === e.subject) delete rest.title;
  // Adding or removing a person is worth saying even though only their id is stored.
  parts.push(...['addMember', 'removeMember'].filter((key) => rest[key]).map((key) => t(KEY_LABELS[key]!)));
  parts.push(...fields(rest, t));
  return parts.join(' · ') || '–';
}
