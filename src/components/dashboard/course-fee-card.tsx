import { getTranslations } from 'next-intl/server'

import { chooseFeePlanAction } from '@/app/(frontend)/actions/checkout'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import type { CourseFeeView } from '@/modules/payments/fee-later'

import { DashboardCard } from './card'

/**
 * "Your course fee" (D115) for a seat taken free under the introductory
 * offer. Before the fee is set: it follows the consultation. Once set: the
 * fee and the two ways to pay it (full, or the instalment dates), each a
 * button; payments are made at the institute's office. Until the first
 * payment, recordings and notes are open on the first class day only.
 * `id="course-fee"` is where the "fee is ready" email lands.
 */
export async function CourseFeeCard({
  fee,
  reference,
  format,
}: {
  fee: CourseFeeView
  reference: string
  format: Format
}) {
  if (fee.status !== 'awaiting_fee' && fee.status !== 'awaiting_plan') return null
  const t = await getTranslations('courseFee')
  const grace = fee.graceUntil ? t('grace', { date: format.startDay(fee.graceUntil) }) : null
  return (
    <DashboardCard id="course-fee" title={t('title')}>
      {fee.status === 'awaiting_fee' || fee.feePaise == null ? (
        <p className="leading-[1.55] text-ink-soft">{t('pending')}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-ink-soft">{t('agreed')}</span>
            <span className="font-display text-2xl font-bold">{format.money(fee.feePaise)}</span>
          </p>
          <p className="leading-[1.55] text-ink-soft">{t('choose')}</p>
          <form action={chooseFeePlanAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="reference" value={reference} />
            <input type="hidden" name="enrollment" value={fee.enrollmentId} />
            {fee.plans.map(({ plan, parts }) => (
              <div
                key={plan}
                className="flex flex-col gap-2 rounded-xl border border-rule bg-paper p-4"
              >
                <p className="font-semibold">
                  {plan === 'full' ? t('full') : t('instalments', { count: parts.length })}
                </p>
                <ul className="flex flex-col gap-1 text-sm text-ink-soft">
                  {parts.map((part) => (
                    <li key={part.number}>
                      {t('part', {
                        amount: format.money(part.amountPaise),
                        date: format.startDay(part.dueOn),
                      })}
                    </li>
                  ))}
                </ul>
                <Button
                  type="submit"
                  name="plan"
                  value={plan}
                  variant={plan === 'full' ? 'default' : 'outline'}
                  className="mt-auto self-start"
                >
                  {plan === 'full' ? t('chooseFull') : t('chooseInstalments')}
                </Button>
              </div>
            ))}
          </form>
          <p className="text-sm leading-[1.55] text-ink-soft">{t('office')}</p>
        </>
      )}
      {grace && <p className="rounded-lg bg-saffron-wash px-3 py-2 text-sm">{grace}</p>}
    </DashboardCard>
  )
}
