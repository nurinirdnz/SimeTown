/**
 * Courier companies' secrets stay in the server's environment; a company row
 * only holds the NAME of the variable. A township admin chooses that name, so
 * it must never reach the server's own secrets (DATABASE_URL, CRON_SECRET,
 * VISITOR_DATA_KEY, ...): only variables set aside for courier integrations,
 * named COURIER_..., can be used. The rule is checked when the name is saved
 * and again every time a secret is read, so an older row cannot bypass it.
 */
export const COURIER_SECRET_PREFIX = 'COURIER_';
export const COURIER_SECRET_ENV_PATTERN = /^COURIER_[A-Z0-9_]{3,56}$/;

export function isCourierSecretEnv(name: string | null | undefined): name is string {
  return typeof name === 'string' && COURIER_SECRET_ENV_PATTERN.test(name);
}

/** The value of a courier integration secret, or null if the name is missing, not a COURIER_ variable, or unset. */
export function courierSecret(name: string | null | undefined): string | null {
  if (!isCourierSecretEnv(name)) return null;
  return process.env[name] || null;
}
