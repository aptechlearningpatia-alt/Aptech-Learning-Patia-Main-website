import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import {
  InstalmentProgress,
  InstalmentSchedule,
  scheduleRows,
} from '@/components/payments/instalment-plan'
import type { Format } from '@/i18n/format'
import { INSTALMENT_REMINDER_DAYS, instalmentState } from '@/modules/enrollment/rules'
import type { InstalmentPlanView } from '@/modules/payments/instalments'

import { DashboardCard } from './card'

/**
 * "Instalments" (M26, D91): where the plan stands, the next part with a Pay
 * pill (on its due date or early), then every part with its due date, state
 * and receipt. `id="instalments"` is where instalment emails and the payment
 * page's return land (instalmentsPath).
 */
export async function InstalmentsCard({
  plan,
  programme,
  format,
  today,
  zone,
}: {
  plan: InstalmentPlanView
  /** Names the list ("Instalments for AI & ML"). */
  programme: string
  format: Format
  /** India-time calendar day. */
  today: string
  /** The viewer's timezone (payment days). */
  zone: string
}) {
  const t = await getTranslations('instalments')
  return (
    <DashboardCard id="instalments" title={t('title')}>
      <InstalmentProgress plan={plan} format={format} today={today} />
      <InstalmentSchedule
        rows={scheduleRows(plan, format, today, zone)}
        label={t('listLabel', { programme })}
      />
      <p className="text-sm leading-[1.55] text-ink-soft">
        {plan.office ? t('office') : t('reminders', { days: INSTALMENT_REMINDER_DAYS })}
      </p>
    </DashboardCard>
  )
}

/**
 * A slim notice at the top of the dashboard while the next instalment is due
 * within the reminder days, due today or overdue (then recordings and notes
 * are paused). Links to the Instalments card. Nothing otherwise.
 */
export async function InstalmentNotice({
  plan,
  format,
  today,
}: {
  plan: InstalmentPlanView
  format: Format
  today: string
}) {
  const next = plan.next
  if (!next || next.processing) return null
  const state = instalmentState(next, today)
  if (state !== 'due_soon' && state !== 'due' && state !== 'overdue') return null
  const t = await getTranslations('instalments')
  return (
    <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[0.875rem] bg-saffron-wash px-4 py-3 text-[0.9375rem] text-ink">
      <span>
        {t('notice', {
          state,
          number: next.number,
          of: next.of,
          amount: format.money(next.amountPaise),
          date: format.startDay(next.dueOn),
        })}
      </span>
      <a
        href="#instalments"
        className="inline-flex items-center gap-1 font-bold underline underline-offset-4"
      >
        {t('see')}
        <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
      </a>
    </p>
  )
}
