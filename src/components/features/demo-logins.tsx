'use client';

import { useState } from 'react';
import { Text } from '@/components/ui/localized-text';
import { cn } from '@/lib/cn';
import { ROLE_LABELS, type Role } from '@/shared/domain';

/** One seeded sign-in per side of the township (scripts/seed.ts). */
const LOGINS: { role: Role; login: string; see: string }[] = [
  { role: 'RESIDENT', login: 'aisyah', see: 'The resident app: points, visitors, parcels, reports and flood alerts.' },
  { role: 'MERCHANT', login: 'kafe', see: 'A shop: record sales, accept points and run Shop Offers.' },
  { role: 'GUARD', login: 'guard', see: 'The main gate: scan visitor passes, log walk-ins and answer SOS calls.' },
  { role: 'COURIER', login: 'courier', see: 'Deliver parcels to the smart lockers.' },
  { role: 'TOWNSHIP_ADMIN', login: 'admin', see: 'The township console: insights, cases, approvals and parcels.' },
  { role: 'HQ_ADMIN', login: 'hq', see: 'Every township, and the programme rules.' },
];

/** Hosted demo only: choosing a role fills in the sign-in form. The visitor still presses Sign in. */
export function DemoLogins({ onPick }: { onPick: (email: string) => void }) {
  const [role, setRole] = useState<Role | null>(null);
  const chosen = LOGINS.find((l) => l.role === role);
  return (
    <section aria-labelledby="demo-logins" className="mb-6 rounded-lg border border-brand-200 bg-brand-50/60 p-4">
      <h2 id="demo-logins" className="text-[15px] font-semibold text-ink-900"><Text>Try the demo</Text></h2>
      <p className="mt-1 text-sm text-ink-600"><Text>Choose a role to fill in its email and password, then press Sign in. The people and data here are made up.</Text></p>
      <div role="group" aria-labelledby="demo-logins" className="mt-3 flex flex-wrap gap-2">
        {LOGINS.map((l) => (
          <button
            key={l.role}
            type="button"
            aria-pressed={l.role === role}
            onClick={() => {
              setRole(l.role);
              onPick(`${l.login}@demo.kita.test`);
            }}
            className={cn(
              'min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 motion-reduce:transition-none',
              l.role === role ? 'border-brand-700 bg-brand-700 text-white' : 'border-ink-200 bg-white text-ink-700 hover:border-ink-300 hover:bg-ink-25',
            )}
          >
            <Text>{ROLE_LABELS[l.role]}</Text>
          </button>
        ))}
      </div>
      <p className={cn('text-sm text-ink-600', chosen && 'mt-3')} role="status">{chosen && <Text>{chosen.see}</Text>}</p>
    </section>
  );
}
