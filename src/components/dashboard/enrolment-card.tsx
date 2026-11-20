import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { TitleBlock, type TitleBlockRow } from '@/components/blueprint/title-block'
import type { Format } from '@/i18n/format'
import type { EnrolmentBoard } from '@/modules/learning/board'
import type { InstalmentPlanView } from '@/modules/payments/instalments'
import { checkoutStatusPath } from '@/modules/payments/service'

import { CardFooter, DashboardCard } from './card'

/**
 * "Your enrolment" (enrolment page): reference, batch, status, level and batch
 * type, dates, class time and what was paid, with the receipt and — while
 * enrolled — the refund request. On an instalment plan (M26) the fee and what's
 * paid so far; each part's receipt is in the Instalments card.
 */
export async function EnrolmentCard({
  board,
  plan = null,
  format,
}: {
  board: EnrolmentBoard
  plan?: InstalmentPlanView | null
  format: Format
}) {
  const [t, tl, ts, ti] = await Promise.all([
    getTranslations('dashboard'),
    getTranslations('labels'),
    getTranslations('schedule'),
    getTranslations('instalments'),
  ])
  const { batch, enrolment } = board
  const rows: TitleBlockRow[] = [
    { label: t('enrolment.reference'), value: enrolment.reference, wide: true },
    { label: t('enrolment.batch'), value: batch.code },
    { label: t('enrolment.status'), value: t(`status.${enrolment.status}`) },
    ...(batch.level ? [{ label: t('enrolment.level'), value: tl(`level.${batch.level}`) }] : []),
    ...(batch.batchType
      ? [{ label: t('enrolment.batchType'), value: tl(`batchType.${batch.batchType}`) }]
      : []),
    {
      label: t('enrolment.dates'),
      value: format.dateRange(batch.startDate, batch.endDate),
      wide: true,
    },
    {
      label: t('enrolment.classTime'),
      value: ts('dayTime', {
        days: format.days(batch.weekdays),
        time: format.zonedTimeRange(
          batch.startTime,
          batch.durationMinutes,
          batch.timezone,
          batch.startDate,
        ),
      }),
      wide: true,
    },
    ...(plan
      ? [
          {
            label: t('enrolment.fee'),
            value: ti('feeLine', {
              total: format.money(plan.totalPaise),
              count: plan.instalments.length,
            }),
            wide: true,
          },
          { label: t('enrolment.paid'), value: format.money(plan.paidPaise) },
        ]
      : [{ label: t('enrolment.paid'), value: format.money(enrolment.totalPaise) }]),
  ]
  return (
    <DashboardCard id="enrolment" title={t('enrolment.title')}>
      <TitleBlock label={t('enrolment.title')} rows={rows} />
      {board.receiptNumber && (
        <CardFooter>
          {plan ? (
            <a href="#instalments" className="text-sm font-bold underline underline-offset-4">
              {ti('see')}
            </a>
          ) : (
            <a
              href={`/receipts/${board.receiptNumber}`}
              className="text-sm font-bold underline underline-offset-4"
            >
              {t('receiptLink', { number: board.receiptNumber })}
            </a>
          )}
          {enrolment.status === 'confirmed' && (
            <Link
              href={`${checkoutStatusPath(enrolment.reference)}/cancel`}
              className="text-sm underline underline-offset-4"
            >
              {t('cancel')}
            </Link>
          )}
        </CardFooter>
      )}
    </DashboardCard>
  )
}
