'use client';

import { Text } from '@/components/ui/localized-text';

import { ScrollText } from 'lucide-react';
import { PageHeader } from '@/components/ui/card';
import { CountUp } from '@/components/ui/count-up';
import { Async, EmptyState } from '@/components/ui/feedback';
import { DataTable } from '@/components/ui/table';
import { formatDate } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { formatPoints, formatRM } from '@/shared/domain';
import { DEMO_MODE } from '@/lib/demo';

interface Statements {
  dueThisWeekSen: number;
  successFeesDueSen: number;
  statements: { id: string; period_start: string; period_end: string; amount_sen: number; paid_at: string; sales: number; bill_sen: number; points_given: number; fees_sen: number; offer_discounts_sen: number; success_fees_sen: number; accepted_sen: number; taken_off_sen: number }[];
}

export default function StatementsPage() {
  const data = useApi<Statements>('/merchant/statements');
  return (
    <>
      <PageHeader title="Statements" description="Each week the reward float pays you the full value of the points you accepted. There is no fee for accepting points. A sale made after a payment is in the next statement." />
      <Async state={data}>
        {(d) => (
          <div className="space-y-6">
            {/* The same brand surface as the Home points card and the console Insights hero. */}
            <section className="brand-hero relative animate-rise overflow-hidden rounded-xl p-6 text-white shadow-sm sm:p-7">
              <p className="text-sm font-medium text-brand-100"><Text>Due to you this week</Text></p>
              <p className="mt-2 font-display text-5xl font-bold leading-none tracking-tight tabular-nums">
                <CountUp value={d.dueThisWeekSen} format={formatRM} duration={1400} />
              </p>
              <p className="mt-3 max-w-2xl text-[15px] text-brand-100"><Text>Paid at the next weekly settlement, at 100% of value</Text><Text>{d.successFeesDueSen ? `, less ${formatRM(d.successFeesDueSen)} of Shop Offer success fees still waiting` : ''}</Text>.</p>
            </section>
            {d.statements.length === 0 ? (
              <EmptyState icon={ScrollText} title="No statements yet"><Text>Your first statement appears after the first weekly settlement that includes points you accepted.</Text></EmptyState>
            ) : (
              <DataTable
                caption="Weekly statements"
                rows={d.statements}
                keyOf={(s) => s.id}
                columns={[
                  {
                    header: 'Period',
                    cell: (s) => (
                      <span>
                        <span className="whitespace-nowrap"><Text>{formatDate(s.period_start)}</Text> –</span>{' '}
                        <span className="whitespace-nowrap"><Text>{formatDate(s.period_end)}</Text></span>
                      </span>
                    ),
                  },
                  { header: 'Sales', align: 'right', cell: (s) => s.sales },
                  { header: 'Sales value', align: 'right', cell: (s) => formatRM(s.bill_sen) },
                  { header: 'Points you gave', align: 'right', desktopOnly: true, cell: (s) => formatPoints(s.points_given) },
                  { header: 'Service fee', align: 'right', desktopOnly: true, cell: (s) => formatRM(s.fees_sen) },
                  { header: 'Shop Offer discounts', align: 'right', desktopOnly: true, cell: (s) => formatRM(s.offer_discounts_sen) },
                  { header: 'Success fees', align: 'right', desktopOnly: true, cell: (s) => formatRM(s.success_fees_sen) },
                  { header: 'Points accepted', align: 'right', cell: (s) => formatRM(s.accepted_sen) },
                  {
                    header: 'Paid to you', align: 'right',
                    cell: (s) => (
                      <span className="block">
                        <strong className="text-success-700"><Text>{formatRM(s.amount_sen)}</Text></strong>
                        {s.taken_off_sen > 0 && <span className="block text-xs text-ink-500"><Text>{formatRM(s.taken_off_sen)}</Text> <Text>taken off</Text></span>}
                      </span>
                    ),
                  },
                  { header: 'Paid on', cell: (s) => <span className="inline-block min-w-12"><Text>{formatDate(s.paid_at)}</Text></span> },
                ]}
              />
            )}
            {d.statements.some((s) => s.taken_off_sen > 0) && (
              <p className="text-sm text-ink-500"><Text>Taken off: points returned on refunds, and success fees your reward pool could not cover.</Text></p>
            )}
            {DEMO_MODE && <p className="text-sm text-ink-500"><Text>Demo environment: payments are recorded, not sent.</Text></p>}
          </div>
        )}
      </Async>
    </>
  );
}
