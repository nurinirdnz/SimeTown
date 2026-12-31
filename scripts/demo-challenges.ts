import './env';
import { getConfig } from '../src/server/config';
import { getDb } from '../src/server/db/client';
import { runFloatCheck } from '../src/server/modules/ledger/finance';
import { refreshDemoChallenges } from './seed-live-challenges';

/**
 * Usage: npm run demo:challenges       shows which demo challenges have run out; changes nothing
 *        npm run demo:challenges:add   adds them again
 * Works on the database in DATABASE_URL. See docs/DEMO_TESTING.md, "If something looks empty".
 */
async function main() {
  const config = getConfig();
  if (config.APP_ENV === 'production') throw new Error('Refusing to add demo data when APP_ENV=production.');
  const apply = process.argv.includes('--apply');
  // The host only: the address also holds the database password.
  console.log(`Database: ${config.DATABASE_URL.startsWith('pglite:') ? 'local demo (PGlite)' : new URL(config.DATABASE_URL).hostname}\n`);
  const db = await getDb();
  try {
    const now = new Date();
    const added = await refreshDemoChallenges(db, { now, apply, log: (line) => console.log(`  ${line}`) });
    if (!added.length) console.log('\nEvery demo challenge is running. Nothing to add.');
    else if (!apply) console.log('\nNothing was changed. To add them: npm run demo:challenges:add');
    else {
      const check = await runFloatCheck(db, null, now);
      console.log(`\nAdded ${added.length}. Float check: ${check.ok ? 'OK' : `FAILED: ${check.issues.join(' ')}`}`);
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
