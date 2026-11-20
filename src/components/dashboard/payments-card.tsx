import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import type { Format } from '@/i18n/format'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { PastView, PaymentView } from '@/modules/learning/board'
import { checkoutStatusPath } from '@/modules/payments/service'

import { CARD_CLASS, DashboardCard } from './card'

/**
 * The learner's payments (real ones only) with their receipts. Amounts paid
 * are the only money shown. A payment for an instalment says which one
 * ("Instalment 2 of 3", M26).
 */
export async function PaymentsCard({
  payments,
  parts,
  format,
}: {
  payments: PaymentView[]
  /** Instalment id → its place in the plan. */
  parts?: Map<number, { number: number; of: number }>
  format: Format
}) {
  const [t, ti] = await Promise.all([getTranslations('dashboard'), getTranslations('instalments')])
  return (
    <DashboardCard id="payments" title={t('payments')}>
      <div className="relative overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="annot text-xs text-ink-soft">
            <tr>
              <th scope="col" className="py-2 pr-4">
                {t('date')}
              </th>
              <th scope="col" className="py-2 pr-4">
                {t('course')}
              </th>
              <th scope="col" className="py-2 pr-4 text-right">
                {t('amount')}
              </th>
              <th scope="col" className="py-2 pr-4">
                {t('paymentStatus')}
              </th>
              <th scope="col" className="py-2">
                <span className="sr-only">{t('receipt')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-t border-rule">
                <td className="py-2.5 pr-4 whitespace-nowrap">
                  {format.date(todayIn(DEFAULT_TIMEZONE, new Date(p.at)))}
                </td>
                <td className="py-2.5 pr-4">
                  <span className="font-semibold">{p.course}</span>
                  <span className="block whitespace-nowrap text-ink-soft">{p.reference}</span>
                  {p.instalmentId && parts?.get(p.instalmentId) && (
                    <span className="block whitespace-nowrap text-ink-soft">
                      {ti('part', parts.get(p.instalmentId)!)}
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-4 text-right whitespace-nowrap tabular-nums">
                  {format.money(p.amountPaise)}
                </td>
                <td className="py-2.5 pr-4">{t(`paymentStatuses.${p.status}`)}</td>
                <td className="py-2.5 whitespace-nowrap">
                  {p.receiptNumber && (
                    <a href={`/receipts/${p.receiptNumber}`} className="font-semibold underline">
                      {t('receiptLink', { number: p.receiptNumber })}
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardCard>
  )
}

/** Finished, cancelled and withdrawn enrolments, folded away. */
export async function PastEnrolments({ past }: { past: PastView[] }) {
  const t = await getTranslations('dashboard')
  return (
    <details className={cn(CARD_CLASS, 'gap-0')}>
      <summary className="cursor-pointer font-semibold">
        {t('past', { count: past.length })}
      </summary>
      <ul className="mt-4 flex flex-col gap-2">
        {past.map((p) => (
          <li key={p.reference} className="flex flex-wrap gap-x-3">
            <Link
              href={
                p.status === 'completed'
                  ? `/dashboard/${p.reference}`
                  : checkoutStatusPath(p.reference)
              }
              className="font-semibold underline"
            >
              {p.title} ({p.batchCode})
            </Link>
            <span className="text-ink-soft">{t(`status.${p.status}`)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
