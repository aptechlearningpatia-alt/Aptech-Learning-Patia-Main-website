import { Download } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { payInstalmentAction } from '@/app/(frontend)/actions/checkout'
import { Chip } from '@/components/blueprint/chip'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import { type InstalmentState, instalmentState } from '@/modules/enrollment/rules'
import type { InstalmentPlanView } from '@/modules/payments/instalments'

/** One instalment, formatted for a schedule list. */
export type ScheduleRow = {
  number: number
  of: number
  /** "₹11,667" */
  amount: string
  /** "Wed 30 Dec 2026" */
  due: string
  /** "9 Nov 2026" once paid, else null. */
  paidOn: string | null
  state: InstalmentState
  receiptHref: string | null
}

/** The chip tone for each learner-facing instalment state (the words carry the meaning). */
export const INSTALMENT_CHIP: Record<
  InstalmentState,
  'solid' | 'outline' | 'notice' | 'danger' | 'dashed'
> = {
  paid: 'solid',
  upcoming: 'outline',
  due_soon: 'notice',
  due: 'notice',
  overdue: 'danger',
  cancelled: 'dashed',
}

/**
 * An instalment plan's parts as schedule rows, their states as of `today`
 * (India time); payment days in the viewer's timezone.
 */
export function scheduleRows(
  plan: InstalmentPlanView,
  format: Format,
  today: string,
  zone: string = DEFAULT_TIMEZONE,
) {
  return plan.instalments.map(
    (part): ScheduleRow => ({
      number: part.number,
      of: part.of,
      amount: format.money(part.amountPaise),
      due: format.startDay(part.dueOn),
      paidOn: part.paidAt ? format.date(todayIn(zone, new Date(part.paidAt))) : null,
      state: instalmentState(part, today),
      receiptHref: part.receiptNumber ? `/receipts/${part.receiptNumber}` : null,
    }),
  )
}

/**
 * An instalment plan's parts in order (M26, D91): number, amount, due date,
 * state and — once paid — its own receipt. Used on the done step and the
 * dashboard.
 */
export async function InstalmentSchedule({
  rows,
  label,
  className,
}: {
  rows: ScheduleRow[]
  /** Names the list for screen readers. */
  label: string
  className?: string
}) {
  const t = await getTranslations('instalments')
  const receipts = rows.some((row) => row.receiptHref)
  return (
    <ol aria-label={label} className={cn('flex flex-col', className)}>
      {rows.map((row) => (
        <li
          key={row.number}
          // Each row is its own grid with fixed columns, so amounts and states line up; on phones
          // the amount, state and receipt make a second line under the text.
          className={cn(
            'grid grid-cols-[1.75rem_minmax(0,1fr)] items-center gap-x-3.5 gap-y-1.5 border-b border-rule py-3 last:border-b-0 sm:gap-x-4',
            receipts
              ? 'sm:grid-cols-[1.75rem_minmax(0,1fr)_6rem_6rem_6.5rem]'
              : 'sm:grid-cols-[1.75rem_minmax(0,1fr)_6rem_6rem]',
          )}
        >
          <span
            aria-hidden
            className="annot on-black flex size-7 items-center justify-center self-start rounded-[0.5rem] bg-paper text-yellow sm:self-center"
          >
            {row.number}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold">{t('part', { number: row.number, of: row.of })}</span>
            <span className="text-sm text-ink-soft">
              {row.paidOn ? t('paidOn', { date: row.paidOn }) : t('due', { date: row.due })}
            </span>
          </span>
          <span className="col-start-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 sm:contents">
            <span className="font-bold tabular-nums sm:text-right">{row.amount}</span>
            <Chip
              tone={INSTALMENT_CHIP[row.state]}
              className="justify-self-start px-2.5 py-1 text-xs font-bold"
            >
              {t(`states.${row.state}`)}
            </Chip>
            {row.receiptHref && (
              <a
                href={row.receiptHref}
                aria-label={t('receiptLabel', { number: row.number })}
                className="inline-flex min-h-9 items-center gap-1.5 justify-self-end text-sm font-bold hover:underline"
              >
                <Download aria-hidden strokeWidth={2.2} className="size-4" />
                {t('receipt')}
              </a>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Where an instalment plan stands (NX-Profile board): "Paid ₹X of ₹Y", a bar
 * of paid parts, the next part and its due date — or that it is overdue
 * (recordings and notes pause), being confirmed, or fully paid — and a pill
 * that pays the next part online (on its due date or early). The pill is
 * yellow where it is the page's main action (profile), else ink.
 */
export async function InstalmentProgress({
  plan,
  format,
  today,
  accent = false,
  className,
}: {
  plan: InstalmentPlanView
  format: Format
  /** India-time calendar day, for due-date states. */
  today: string
  accent?: boolean
  className?: string
}) {
  const t = await getTranslations('instalments')
  const live = plan.instalments.filter((part) => part.status !== 'cancelled')
  const paid = live.filter((part) => part.status === 'paid')
  const next = plan.next
  const nextState = next ? instalmentState(next, today) : null
  const strong = (chunks: React.ReactNode) => <strong className="text-ink">{chunks}</strong>

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-4 rounded-[1.125rem] bg-paper px-5 py-[1.125rem] dark:bg-paper-sunken',
        className,
      )}
    >
      <div className="flex min-w-0 flex-[1_1_17.5rem] flex-col gap-2">
        <p className="flex flex-wrap justify-between gap-2 text-sm">
          <span className="font-bold">
            {t('paidOf', {
              paid: format.money(plan.paidPaise),
              total: format.money(plan.totalPaise),
            })}
          </span>
          <span className="text-ink-soft">
            {t('count', { paid: paid.length, of: plan.instalments.length })}
          </span>
        </p>
        <span aria-hidden className="flex gap-1.5">
          {plan.instalments.map((part) => (
            <span
              key={part.number}
              className={cn(
                'h-2 flex-1 rounded-full',
                part.status === 'paid'
                  ? 'bg-yellow'
                  : part.status === 'overdue'
                    ? 'bg-danger'
                    : 'bg-rule',
              )}
            />
          ))}
        </span>
        <p className="text-sm text-ink-soft">
          {!next
            ? live.length && paid.length === live.length
              ? t('paidOff')
              : t('closed')
            : next.processing
              ? t('processing', { number: next.number })
              : nextState === 'overdue'
                ? t.rich('overdue', {
                    number: next.number,
                    amount: format.money(next.amountPaise),
                    date: format.startDay(next.dueOn),
                    b: strong,
                  })
                : t.rich('next', {
                    amount: format.money(next.amountPaise),
                    date: format.startDay(next.dueOn),
                    state: nextState ?? 'upcoming',
                    b: strong,
                  })}
        </p>
      </div>
      {plan.canPay && next && (
        <form action={payInstalmentAction}>
          <input type="hidden" name="reference" value={plan.reference} />
          <input type="hidden" name="instalment" value={next.number} />
          <Button
            type="submit"
            variant={accent ? 'accent' : 'default'}
            className="h-12 px-[1.375rem] text-[0.9375rem] font-bold"
          >
            {t('pay', { amount: format.money(next.amountPaise) })}
            <span className="sr-only"> {t('payWhich', { number: next.number, of: next.of })}</span>
          </Button>
        </form>
      )}
    </div>
  )
}
