import { ArrowRight, Check, CircleAlert, Clock3 } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { cancelEnrollmentAction, retryPaymentAction } from '@/app/(frontend)/actions/checkout'
import { InstalmentSchedule } from '@/components/payments/instalment-plan'
import { StudentIdPanel } from '@/components/site/student-id-panel'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import type { Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { enrolDonePath, enrolPath } from '@/modules/catalog/programmes'
import { INSTALMENT_REMINDER_DAYS } from '@/modules/enrollment/rules'
import type { EnrolDoneView } from '@/modules/payments/enrol-done'

import { ENROL_TITLE, NEXT_PILL } from './shell'

const TILE = 'flex size-14 items-center justify-center rounded-[1.125rem]'

/** The state's icon tile (board: the yellow check on a confirmed enrolment). */
function Tile({ kind }: { kind: 'check' | 'clock' | 'alert' }) {
  if (kind === 'check')
    return (
      <span
        aria-hidden
        className={cn(
          TILE,
          'bg-yellow text-black motion-safe:animate-rise [animation-delay:100ms]',
        )}
      >
        <Check strokeWidth={2.8} className="size-7" />
      </span>
    )
  if (kind === 'clock')
    return (
      <span aria-hidden className={cn(TILE, 'bg-paper-sunken text-ink')}>
        <Clock3 className="size-7" />
      </span>
    )
  return (
    <span aria-hidden className={cn(TILE, 'bg-danger-wash text-danger')}>
      <CircleAlert className="size-7" />
    </span>
  )
}

const BODY = 'text-base leading-[1.6] text-ink-soft'

/** The done card's secondary pills: the same 50px height as the step pills. */
const SECONDARY_PILL = 'h-[3.125rem] px-[1.375rem] text-sm'

/**
 * The done step's card: the real state of an enrolment and the one thing to
 * do next (D39: only the payment provider's verified message, or a payment
 * staff record, confirms a seat — this page only reads). Shows the student ID
 * and the community link only once confirmed. "Check again" is a plain link
 * to the same page: a full, server-rendered reload, no timer.
 */
export async function DoneContent({ view, locale }: { view: EnrolDoneView; locale: Locale }) {
  const t = await getTranslations('enrol.done')
  const format = createFormat(locale)
  const self = enrolDonePath(view.reference)
  const help = (
    <Button asChild variant="outline" className={SECONDARY_PILL}>
      <Link href="/support/new">{t('help')}</Link>
    </Button>
  )
  const checkAgain = (
    <Button asChild variant="outline" className={SECONDARY_PILL}>
      <a href={self}>{t('checkAgain')}</a>
    </Button>
  )
  const cancel = (
    <form action={cancelEnrollmentAction}>
      <input type="hidden" name="reference" value={view.reference} />
      <Button type="submit" variant="link" className="px-0">
        {t('cancelUnpaid')}
      </Button>
    </form>
  )
  const retry = (label: string) => (
    <form action={retryPaymentAction}>
      <input type="hidden" name="reference" value={view.reference} />
      <Button type="submit" variant="accent" className={NEXT_PILL}>
        {label}
        <ArrowRight aria-hidden />
      </Button>
    </form>
  )
  const receipt = view.receiptHref && (
    <Button asChild variant="outline" className={SECONDARY_PILL}>
      <a href={view.receiptHref}>{t('downloadReceipt')}</a>
    </Button>
  )
  const otherBatches = (
    <Button asChild variant="outline" className={SECONDARY_PILL}>
      <Link href={view.course.batchesHref}>{t('seatLost.other')}</Link>
    </Button>
  )
  const when = view.paidToday ? 'today' : 'other'
  const amount = view.paid ?? view.dueNow

  const states: Record<
    EnrolDoneView['state'],
    { tile?: 'check' | 'clock' | 'alert'; title: string; body: ReactNode; actions?: ReactNode }
  > = {
    confirmed: {
      tile: 'check',
      title: t('confirmed.title'),
      body: (
        <>
          {view.studentId && (
            <StudentIdPanel
              studentId={view.studentId}
              note={t('confirmed.studentIdNote')}
              look="display"
              className="motion-safe:animate-rise [animation-delay:200ms]"
            />
          )}
          {view.instalments ? (
            <>
              <p className={BODY}>
                {view.paid && view.receiptNumber
                  ? `${t('confirmed.paidInstalment', { amount: view.paid, when, date: view.paidOn ?? '', of: view.instalments.length })} ${t('confirmed.receiptEmail', { when })}`
                  : t('confirmed.free')}
              </p>
              <section
                aria-labelledby="done-instalments"
                className="flex flex-col gap-1 rounded-[1.25rem] border border-rule bg-paper px-5 pt-4 pb-2"
              >
                <h2 id="done-instalments" className="annot text-ink-soft">
                  {t('instalments.title')}
                </h2>
                <InstalmentSchedule
                  rows={view.instalments.map((part) => ({ ...part, receiptHref: null }))}
                  label={t('instalments.title')}
                />
                <p className="pb-2 text-sm text-ink-soft">
                  {t('instalments.note', { days: INSTALMENT_REMINDER_DAYS })}
                </p>
              </section>
              <p className={BODY}>{t('confirmed.nextIntro')}</p>
            </>
          ) : (
            <p className={BODY}>
              {view.paid && view.receiptNumber
                ? `${t('confirmed.paid', { amount: view.paid, when, date: view.paidOn ?? '' })} ${t('confirmed.receiptEmail', { when })} `
                : `${t('confirmed.free')} `}
              {t('confirmed.nextIntro')}
            </p>
          )}
          <ol className="flex flex-col gap-2.5">
            {[
              t('confirmed.next.advisor'),
              <>
                {t('confirmed.next.dashboard', {
                  when: format.instant(new Date(view.firstClassAt), view.batchTimeZone),
                })}
                <ViewerTime
                  instant={view.firstClassAt}
                  batchTimeZone={view.batchTimeZone}
                  className="block text-sm text-ink-soft"
                />
              </>,
              ...(view.communityUrl
                ? [
                    t.rich('confirmed.next.community', {
                      name: view.instituteName,
                      link: (chunks) => (
                        <a
                          href={view.communityUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold underline decoration-whatsapp decoration-2 underline-offset-4"
                        >
                          {chunks}
                          <span className="sr-only"> {t('confirmed.newTab')}</span>
                        </a>
                      ),
                    }),
                  ]
                : []),
            ].map((item, i) => (
              <li key={i} className="flex gap-3">
                <span
                  aria-hidden
                  className="annot on-black h-fit shrink-0 rounded-[0.5rem] bg-paper px-2 py-1 text-yellow"
                >
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </>
      ),
      actions: (
        <>
          <Button asChild size="lg" className="h-[3.25rem] px-6 font-bold">
            <Link href="/dashboard">
              {t('confirmed.dashboard')}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          {receipt}
          {view.receiptHref && (
            <Button asChild variant="link" className="px-0">
              <Link href={`${self}/cancel`}>{t('confirmed.refund')}</Link>
            </Button>
          )}
        </>
      ),
    },
    processing: {
      tile: 'clock',
      title: t('processing.title'),
      body: (
        <>
          <p className={BODY}>{t('processing.body')}</p>
          <p className={BODY}>{t('processing.email')}</p>
        </>
      ),
      actions: checkAgain,
    },
    awaiting_offline: {
      tile: 'clock',
      title: t('offline.title'),
      body: (
        <>
          <p className={BODY}>{t('offline.body', { amount: view.dueNow, time: view.holdUntil })}</p>
          <p className={cn(BODY, 'whitespace-pre-line')}>
            {view.offlineInstructions ?? t('offline.noInstructions')}
          </p>
          <p className={BODY}>{t('offline.reference', { reference: view.reference })}</p>
        </>
      ),
      actions: (
        <>
          {help}
          {cancel}
        </>
      ),
    },
    awaiting_payment: {
      tile: 'clock',
      title: t('awaiting.title'),
      body: (
        <>
          <p className={BODY}>{t('awaiting.body', { time: view.holdUntil })}</p>
          <p className={BODY}>{t('awaiting.paidAlready')}</p>
        </>
      ),
      actions: (
        <>
          {retry(t('awaiting.continue'))}
          {checkAgain}
          {cancel}
        </>
      ),
    },
    failed: {
      tile: 'alert',
      title: t('failed.title'),
      body: (
        <>
          <p className={BODY}>
            {view.failureReason
              ? t('failed.reason', { reason: view.failureReason })
              : t('failed.noReason')}
          </p>
          <p className={BODY}>{t('failed.hold', { time: view.holdUntil })}</p>
        </>
      ),
      actions: (
        <>
          {retry(t('failed.retry'))}
          {help}
          {cancel}
        </>
      ),
    },
    expired: {
      title: t('expired.title'),
      body: <p className={BODY}>{t('expired.body')}</p>,
      actions: (
        <Button asChild variant="accent" className={NEXT_PILL}>
          <Link href={enrolPath(view.course.slug, view.batch.code)}>
            {t('expired.again')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ),
    },
    refund_requested: {
      title: t('refundRequested.title'),
      body: (
        <>
          <p className={BODY}>{t('refundRequested.body')}</p>
          <p className={BODY}>{t('refundRequested.seat')}</p>
        </>
      ),
      actions: receipt,
    },
    withdrawn: {
      title: t('withdrawn.title'),
      body: (
        <p className={BODY}>
          {view.refunded ? t('withdrawn.refunded', { amount: view.refunded }) : t('withdrawn.body')}
        </p>
      ),
      actions: (
        <>
          {receipt}
          {otherBatches}
        </>
      ),
    },
    seat_lost: {
      title: view.closeReason === 'hold_expired' ? t('seatLost.title') : t('seatLost.closedTitle'),
      body: (
        <>
          <p className={BODY}>
            {view.closeReason === 'hold_expired'
              ? t('seatLost.body', { amount })
              : t('seatLost.closedBody', { amount })}
          </p>
          <p className={BODY}>{t('seatLost.next')}</p>
        </>
      ),
      actions: otherBatches,
    },
    closed: {
      title: t('closed.title'),
      body: <p className={BODY}>{t('closed.body')}</p>,
      actions: (
        <Button asChild variant="outline" className={SECONDARY_PILL}>
          <Link href={view.course.href}>{t('closed.course')}</Link>
        </Button>
      ),
    },
  }
  const content = states[view.state]

  return (
    <>
      <div role="status" className="flex flex-col gap-4">
        {content.tile && <Tile kind={content.tile} />}
        {view.state !== 'confirmed' && (
          <p className="annot text-ink-soft">{t('reference', { reference: view.reference })}</p>
        )}
        <h1 id="enrol-title" className={ENROL_TITLE}>
          {content.title}
        </h1>
        {content.body}
      </div>
      {content.actions && (
        <div className="flex flex-wrap items-center gap-3">{content.actions}</div>
      )}
    </>
  )
}
