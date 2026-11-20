import { ArrowRight, Download, ReceiptText } from 'lucide-react'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { payInstalmentAction } from '@/app/(frontend)/actions/checkout'
import { Chip } from '@/components/blueprint/chip'
import { INSTALMENT_CHIP, InstalmentProgress } from '@/components/payments/instalment-plan'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import { createFormat, type Format } from '@/i18n/format'
import { todayIn, zonedTimeToUtc } from '@/lib/time'
import { enrolDonePath, type ProgrammeSummary } from '@/modules/catalog/programmes'
import { instalmentState, instituteToday } from '@/modules/enrollment/rules'
import type { EnrolmentRecord, PaymentRecord } from '@/modules/learning/queries'
import type { InstalmentPlanView } from '@/modules/payments/instalments'

import { PANEL_CLASS, ProfilePanelHead } from './panel-head'

type Translate = Awaited<ReturnType<typeof getTranslations<'profile'>>>
type Labels = Awaited<ReturnType<typeof getTranslations<'labels'>>>
type Parts = Awaited<ReturnType<typeof getTranslations<'instalments'>>>

const STATUS_TONE: Record<
  PaymentRecord['status'],
  'solid' | 'info' | 'danger' | 'notice' | 'outline' | 'neutral'
> = {
  succeeded: 'solid',
  pending: 'info',
  failed: 'danger',
  refund_pending: 'notice',
  refunded: 'outline',
  partially_refunded: 'outline',
  created: 'neutral',
}

// 12px side padding (board 16px) and six columns, so every table fits beside the ID card instead of
// scrolling (the board's seven-column instalment table runs past its card and hides status and
// action): on an instalment plan (M26) the board's "for" column is a second line under the receipt,
// and a part still to pay shows its due date with a "Due"/"Overdue" chip. Phones still scroll.
const TH =
  'annot border-b border-rule px-3 py-3 text-left text-xs font-medium whitespace-nowrap text-ink-soft'
const TD = 'border-b border-rule px-3 py-3.5 whitespace-nowrap'
const FOR_LINE = 'block text-[0.8125rem] text-ink-soft'
const ACTION =
  'inline-flex min-h-9 items-center gap-1.5 font-bold hover:underline focus-visible:underline'

/** The state line on an enrolment's band ("enrolled · starts Sat 22 Aug"). */
function stateLine(r: EnrolmentRecord, t: Translate, format: Format): string {
  if (r.status === 'confirmed')
    return r.batch.startDate > todayIn(r.batch.timezone)
      ? t('enrolments.state.upcoming', { date: format.startDay(r.batch.startDate) })
      : t('enrolments.state.confirmed')
  return t(`enrolments.state.${r.status}`)
}

/**
 * One enrolment: the black programme band, the unpaid panel, then its
 * payments. On an instalment plan (M26, board): where the plan stands with
 * the yellow Pay pill, each payment's instalment, the parts still to pay, and
 * the parts adding up to the fee.
 */
function EnrolmentBlock({
  r,
  plan,
  summary,
  t,
  labels,
  ti,
  format,
  zone,
}: {
  r: EnrolmentRecord
  plan: InstalmentPlanView | undefined
  summary: ProgrammeSummary | undefined
  t: Translate
  labels: Labels
  ti: Parts
  format: Format
  zone: string
}) {
  const tone = summary?.tone ?? r.course.tone
  const programme = r.course.fullName ?? r.course.title
  const { batch } = r
  const weeks = batch.level ? (summary?.weeks[batch.level] ?? 0) : 0
  const days = format.dayPattern(batch.weekdays)
  const time = format.zonedTimeRange(
    batch.startTime,
    batch.durationMinutes,
    batch.timezone,
    batch.startDate,
  )
  const upcoming = r.status === 'confirmed' && batch.startDate > todayIn(batch.timezone)
  const total = plan
    ? ti('feeLine', { total: format.money(r.totalPaise), count: plan.instalments.length })
    : format.money(r.totalPaise)
  const fee =
    r.discountPaise > 0
      ? t('enrolments.feeDiscount', { total, discount: format.money(r.discountPaise) })
      : total
  const today = instituteToday()
  const partOf = (id: number | null) => plan?.instalments.find((part) => part.id === id)
  // The parts not paid yet, as rows after the payments (board: "Not yet issued · Due …").
  const owed =
    plan?.instalments.filter(
      (part) => part.status !== 'paid' && !r.payments.some((p) => p.instalmentId === part.id),
    ) ?? []
  const collecting = r.status === 'confirmed' || r.status === 'completed'
  const facts: { label: string; value: React.ReactNode }[] = [
    ...(batch.level
      ? [
          {
            label: t('enrolments.level'),
            value: weeks
              ? t('enrolments.levelWeeks', { level: labels(`level.${batch.level}`), weeks })
              : labels(`level.${batch.level}`),
          },
        ]
      : []),
    {
      label: t('enrolments.batch'),
      value: batch.batchType
        ? t('enrolments.batchLine', {
            type: labels(`batchType.${batch.batchType}`),
            days,
            time,
          })
        : `${days}, ${time}`,
    },
    { label: t('enrolments.dates'), value: format.dayRange(batch.startDate, batch.endDate) },
    { label: t('enrolments.fee'), value: fee },
    {
      label: t('enrolments.reference'),
      value: (
        <span translate="no" className="font-mono">
          {r.reference}
        </span>
      ),
    },
  ]

  return (
    <article aria-labelledby={`enrolment-${r.id}-title`} className="flex flex-col gap-3.5">
      <div
        data-tone={tone ?? undefined}
        className="on-black tone-glow flex flex-col gap-3.5 rounded-lg border border-transparent bg-paper p-[1.375rem] dark:border-rule"
      >
        <p className="annot text-xs text-tone-deep">{stateLine(r, t, format)}</p>
        <h3 id={`enrolment-${r.id}-title`} className="text-2xl leading-[1.1] tracking-[-0.02em]">
          {programme}
        </h3>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.375rem),1fr))] gap-x-[1.125rem] gap-y-3">
          {facts.map((f) => (
            <div key={f.label} className="flex min-w-0 flex-col gap-1">
              <dt className="annot text-xs text-ink-soft">{f.label}</dt>
              <dd className="text-sm leading-[1.4] font-semibold [overflow-wrap:anywhere]">
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
        {upcoming && (
          <ViewerTime
            instant={zonedTimeToUtc(batch.startDate, batch.startTime, batch.timezone).toISOString()}
            batchTimeZone={batch.timezone}
            className="text-sm"
          />
        )}
        {(r.status === 'confirmed' || r.status === 'completed') && (
          <Link
            href={`/dashboard/${r.reference}`}
            className="inline-flex items-center gap-1.5 self-start text-sm font-semibold underline decoration-tone decoration-2 underline-offset-4"
          >
            {t('enrolments.open')}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      {r.status === 'pending_payment' && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[1.125rem] bg-paper px-5 py-[1.125rem] dark:bg-paper-sunken">
          <div className="flex flex-[1_1_17.5rem] flex-col gap-1.5">
            <p className="text-sm font-bold">
              {t('enrolments.notPaid', {
                amount: format.money(plan?.instalments[0]?.amountPaise ?? r.totalPaise),
              })}
            </p>
            <p className="text-sm text-ink-soft">{t('enrolments.notPaidNote')}</p>
          </div>
          <Button asChild className="h-12 px-[1.375rem] text-[0.9375rem] font-bold">
            <Link href={enrolDonePath(r.reference)}>{t('enrolments.finishPayment')}</Link>
          </Button>
        </div>
      )}
      {plan && collecting && (
        <InstalmentProgress plan={plan} format={format} today={today} accent />
      )}
      {(r.payments.length > 0 || (plan && collecting)) && (
        <div
          className="relative overflow-x-auto rounded-[1.125rem] border border-rule"
          tabIndex={0}
          role="region"
          aria-labelledby={`payments-${r.id}`}
        >
          <table className="w-full min-w-[36rem] border-collapse text-sm">
            <caption id={`payments-${r.id}`} className="sr-only">
              {t('enrolments.table', { programme })}
            </caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  {t('enrolments.columns.receipt')}
                </th>
                <th scope="col" className={TH}>
                  {t('enrolments.columns.date')}
                </th>
                <th scope="col" className={TH}>
                  {t('enrolments.columns.paidBy')}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  {t('enrolments.columns.amount')}
                </th>
                <th scope="col" className={TH}>
                  {t('enrolments.columns.status')}
                </th>
                <th scope="col" className={`${TH} text-right`}>
                  <span className="sr-only">{t('enrolments.columns.action')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.payments.map((p) => {
                const part = partOf(p.instalmentId)
                return (
                  <tr key={p.id}>
                    <td className={TD}>
                      {p.receiptNumber ? (
                        <span translate="no" className="font-mono text-[0.8125rem]">
                          {p.receiptNumber}
                        </span>
                      ) : (
                        <span className="text-ink-soft">{t('enrolments.notIssued')}</span>
                      )}
                      {plan && (
                        <span className={FOR_LINE}>
                          {part
                            ? ti('part', { number: part.number, of: part.of })
                            : t('enrolments.fullFee')}
                        </span>
                      )}
                    </td>
                    <td className={TD}>{format.startDay(todayIn(zone, new Date(p.at)))}</td>
                    <td className={TD}>{t('enrolments.methods', { method: p.method })}</td>
                    <td className={`${TD} text-right font-bold tabular-nums`}>
                      {format.money(p.amountPaise)}
                      {p.refundedPaise > 0 && (
                        <span className="block text-xs font-medium text-ink-soft">
                          {t('enrolments.refunded', { amount: format.money(p.refundedPaise) })}
                        </span>
                      )}
                    </td>
                    <td className={TD}>
                      <Chip tone={STATUS_TONE[p.status]} className="px-2.5 py-1 text-xs font-bold">
                        {t(`enrolments.statuses.${p.status}`)}
                      </Chip>
                    </td>
                    <td className={`${TD} text-right`}>
                      {p.receiptNumber && (
                        <a
                          href={`/receipts/${p.receiptNumber}`}
                          aria-label={t('enrolments.downloadLabel', { number: p.receiptNumber })}
                          className={ACTION}
                        >
                          <Download aria-hidden strokeWidth={2.2} className="size-4" />
                          {t('enrolments.download')}
                        </a>
                      )}
                    </td>
                  </tr>
                )
              })}
              {owed.map((part) => {
                const overdue = instalmentState(part, today) === 'overdue'
                // Board: the next part to pay gets "Pay now" (the same action as the Pay pill above).
                const payable = plan?.canPay && plan.next?.id === part.id
                return (
                  <tr key={`part-${part.id}`}>
                    <td className={TD}>
                      <span className="text-ink-soft">{t('enrolments.notYetIssued')}</span>
                      <span className={FOR_LINE}>
                        {ti('part', { number: part.number, of: part.of })}
                      </span>
                    </td>
                    <td className={TD}>{format.startDay(part.dueOn)}</td>
                    <td className={`${TD} text-ink-soft`}>
                      <span aria-hidden>—</span>
                      <span className="sr-only">{t('enrolments.notPaidYet')}</span>
                    </td>
                    <td className={`${TD} text-right font-bold tabular-nums`}>
                      {format.money(part.amountPaise)}
                    </td>
                    <td className={TD}>
                      <Chip
                        tone={overdue ? INSTALMENT_CHIP.overdue : 'notice'}
                        className="px-2.5 py-1 text-xs font-bold"
                      >
                        {ti(overdue ? 'states.overdue' : 'states.due')}
                      </Chip>
                    </td>
                    <td className={`${TD} text-right`}>
                      {payable && (
                        <form action={payInstalmentAction}>
                          <input type="hidden" name="reference" value={plan.reference} />
                          <input type="hidden" name="instalment" value={part.number} />
                          <button type="submit" className={`${ACTION} underline`}>
                            {t('enrolments.payNow')}
                            <span className="sr-only">
                              {' '}
                              {ti('payWhich', { number: part.number, of: part.of })}
                            </span>
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className="px-3 py-3.5 text-left font-bold">
                  {t('enrolments.total')}
                </th>
                <td className="px-3 py-3.5 text-right font-bold tabular-nums">
                  {format.money(r.totalPaise)}
                </td>
                <td colSpan={2} className="px-3 py-3.5" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {plan && (
        <p className="text-sm leading-[1.55] text-ink-soft">
          {ti('sum', {
            parts: format.list(plan.instalments.map((part) => format.money(part.amountPaise))),
            total: format.money(plan.totalPaise),
          })}
        </p>
      )}
    </article>
  )
}

/**
 * The learner's enrolments with their payments and receipts (board
 * "Enrolment & receipts"). Amounts appear only here (D60).
 */
export async function EnrolmentSection({
  records,
  plans,
  programmes,
  zone,
}: {
  records: EnrolmentRecord[]
  /** Instalment plans by enrolment id (M26); enrolments paid in full aren't in it. */
  plans: Map<number, InstalmentPlanView>
  programmes: ProgrammeSummary[]
  /** The viewer's timezone (payment dates). */
  zone: string
}) {
  const [t, labels, ti, locale] = await Promise.all([
    getTranslations('profile'),
    getTranslations('labels'),
    getTranslations('instalments'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const supportHref =
    records.length === 1 ? `/support/new?enrollment=${records[0]!.id}` : '/support/new'
  return (
    <section id="enrolment" aria-labelledby="enrolment-title" className={PANEL_CLASS}>
      <ProfilePanelHead
        icon={ReceiptText}
        titleId="enrolment-title"
        title={t('enrolments.title')}
        description={t('enrolments.description')}
      />
      {records.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-rule-strong p-6">
          <p className="font-bold">{t('enrolments.empty.title')}</p>
          <p className="text-sm text-ink-soft">{t('enrolments.empty.body')}</p>
          <Button asChild>
            <Link href="/programmes">{t('enrolments.empty.cta')}</Link>
          </Button>
        </div>
      ) : (
        records.map((r) => (
          <EnrolmentBlock
            key={r.id}
            r={r}
            plan={plans.get(r.id)}
            summary={programmes.find((p) => p.id === r.course.id)}
            t={t}
            labels={labels}
            ti={ti}
            format={format}
            zone={zone}
          />
        ))
      )}
      <p className="text-sm leading-[1.55] text-ink-soft">
        {t.rich('enrolments.note', {
          link: (c) => (
            <Link href={supportHref} className="font-bold text-ink underline">
              {c}
            </Link>
          ),
        })}
      </p>
    </section>
  )
}
