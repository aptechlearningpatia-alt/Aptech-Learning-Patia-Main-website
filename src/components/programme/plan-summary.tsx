'use client'

import { ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type ReactNode, useId } from 'react'

import { contactLinks } from '@/components/site/contact-links'
import { useOffer } from '@/components/site/offer-context'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import { planBatches, type PlanSelection, type ProgrammePlan } from '@/modules/catalog/plan'
import { INSTALMENT_COUNT } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

/** The programme a plan is built for: what the plan's copy and links need. */
export type PlanProgramme = { slug: string; shortName: string; tone: SubjectTone }

type PlanViewProps = {
  programme: PlanProgramme
  plan: ProgrammePlan
  /** What the plan shows (resolvePlan). */
  selection: PlanSelection
}

/** What the plan's main button does, and why there's no batch to enrol in when there isn't. */
export type PlanAction = {
  /** enrol: the batch's checkout; notify: an upcoming batch; waitlist: every batch of the kind is full; askNext: nothing listed at the level. */
  kind: 'enrol' | 'notify' | 'waitlist' | 'askNext'
  href: string
  /** Shown instead of the fee when there is no batch to pick. */
  notice: 'allFull' | 'noBatch' | null
}

/**
 * The plan's main action, shared by "your plan" and the "ready to start?"
 * band: Enrol in an open batch (its checkout, sign-in first), get notified
 * about an upcoming one, join the waitlist when every batch of the kind is
 * full, or ask about the next batch when the level has none. Null when the
 * programme offers no level yet.
 */
export function planAction(
  slug: string,
  plan: Pick<ProgrammePlan, 'batches'>,
  selection: PlanSelection,
): PlanAction | null {
  const { level, type, batch } = selection
  if (!level) return null
  if (batch?.status === 'open') return { kind: 'enrol', href: batch.enrolHref, notice: null }
  if (batch) return { kind: 'notify', href: contactLinks.notify(slug, batch.code), notice: null }
  const listed = planBatches(plan.batches, level, type)
  if (listed[0])
    return {
      kind: 'waitlist',
      href: contactLinks.waitlist(slug, listed[0].code),
      notice: 'allFull',
    }
  return { kind: 'askNext', href: contactLinks.course(slug), notice: 'noBatch' }
}

/** The label of each plan action in `programme`'s messages. */
const ACTION_LABELS = {
  enrol: 'plan.summary.enrol',
  notify: 'plan.summary.notify',
  waitlist: 'plan.waitlist',
  askNext: 'plan.askNext',
} as const

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-rule py-3.5 leading-tight">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  )
}

/**
 * "your plan": the black card beside the choices — the programme and level,
 * the batch's days and times (in its timezone and the visitor's own), the
 * length, the start date, the fee with its instalment preview, and Enrol (or
 * what to do instead when there's no batch to enrol in). Inside "Build your
 * plan", the only place fees appear (D60). Each change is announced politely.
 */
export function PlanSummary({ programme, plan, selection }: PlanViewProps) {
  const t = useTranslations('programme')
  const tl = useTranslations('labels')
  const { level, type, batch } = selection
  const offer = useOffer()
  const action = planAction(programme.slug, plan, selection)
  const levelLabel = level ? tl(`level.${level}`) : ''
  const typeLabel = type ? tl(`batchType.${type}`) : ''
  const weeks = plan.levels.find((l) => l.level === level)?.weeks ?? 0
  const notice =
    action?.notice === 'allFull'
      ? t('plan.allFull', { type: typeLabel })
      : action?.notice === 'noBatch'
        ? t('plan.noBatch')
        : null
  const status = batch
    ? offer
      ? t('plan.summary.statusOffer', {
          programme: programme.shortName,
          level: levelLabel,
          type: typeLabel,
          date: batch.starts,
        })
      : t('plan.summary.status', {
          programme: programme.shortName,
          level: levelLabel,
          type: typeLabel,
          date: batch.starts,
          fee: batch.fee,
          amount: batch.instalment,
          count: INSTALMENT_COUNT,
        })
    : t('plan.summary.statusNone', {
        programme: programme.shortName,
        level: levelLabel,
        notice: notice ?? '',
      })

  return (
    <section
      aria-labelledby="plan-summary-title"
      data-tone={programme.tone}
      className="on-black tone-glow flex min-w-0 flex-[2_1_21.25rem] flex-col gap-4 rounded-[1.75rem] border border-black bg-paper p-[clamp(1.5rem,3vw,2.25rem)] text-ink dark:border-rule"
    >
      <h3 id="plan-summary-title" className="annot text-tone-deep">
        {t('plan.summary.label')}
      </h3>
      <p className="font-display text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em]">
        {t('plan.summary.title', { programme: programme.shortName, level: levelLabel })}
      </p>
      {batch ? (
        <p className="-mt-1 flex flex-col gap-1 text-[0.9375rem] text-ink-soft">
          <span>
            {t('plan.summary.schedule', { type: typeLabel, days: batch.days, time: batch.time })}
          </span>
          <ViewerTime
            instant={batch.firstClassAt}
            batchTimeZone={batch.timezone}
            className="text-[0.8125rem]"
          />
        </p>
      ) : type ? (
        <p className="-mt-1 text-[0.9375rem] text-ink-soft">
          {t('plan.summary.typeOnly', { type: typeLabel })}
        </p>
      ) : null}
      <dl className="flex flex-col border-t border-rule">
        <Row label={t('plan.summary.duration')}>{t('plan.summary.weeks', { weeks })}</Row>
        {batch && (
          <>
            <Row label={t('plan.summary.starts')}>{batch.starts}</Row>
            <Row label={t('plan.summary.fee')}>
              {offer ? (
                <span className="flex items-baseline gap-2.5">
                  <span className="text-ink-soft line-through decoration-2">{offer.was}</span>
                  <span className="font-display text-[1.625rem] leading-none font-bold tracking-[-0.02em] text-yellow">
                    {t('plan.summary.freeNow')}
                  </span>
                </span>
              ) : (
                <span className="font-display text-[1.625rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
                  {batch.fee}
                </span>
              )}
            </Row>
            {!offer && (
              <Row label={t('plan.summary.instalments')}>
                {t('plan.summary.instalmentValue', {
                  amount: batch.instalment,
                  count: INSTALMENT_COUNT,
                })}
              </Row>
            )}
          </>
        )}
      </dl>
      {batch ? (
        <p className="text-[0.8125rem] leading-normal text-ink-soft">
          {offer
            ? t('plan.summary.noteOffer')
            : t('plan.summary.note', { count: INSTALMENT_COUNT })}
        </p>
      ) : (
        notice && (
          <p className="rounded-[0.875rem] bg-paper-sunken px-4 py-3 text-[0.9375rem]">{notice}</p>
        )
      )}
      <div className="mt-auto flex flex-col gap-3 pt-2">
        {action && (
          <Button asChild size="lg" className="w-full bg-tone text-tone-ink hover:bg-tone/90">
            <a href={action.href}>
              {offer && action.kind === 'enrol'
                ? t('plan.summary.enrolFree')
                : t(ACTION_LABELS[action.kind])}
            </a>
          </Button>
        )}
        <Button
          asChild
          size="lg"
          variant="outline"
          className="w-full border border-rule bg-ink/8 hover:border-ink"
        >
          <a href={contactLinks.advisor()}>{t('plan.summary.advisor')}</a>
        </Button>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {status}
      </p>
    </section>
  )
}

/**
 * The yellow "ready to start?" band after "Build your plan" (board): the plan's
 * name, its start date and the same main action, plus "Talk to an advisor".
 * Never the fee (D60, D69): it sits outside #plan. The same yellow and black
 * in both themes; focus rings are black (yellow would vanish on yellow).
 */
export function ReadyBand({ programme, plan, selection }: PlanViewProps) {
  const t = useTranslations('programme')
  const tl = useTranslations('labels')
  const uid = useId()
  const { level, type, batch } = selection
  const action = planAction(programme.slug, plan, selection)
  const title =
    level && type && batch
      ? t('ready.title', {
          programme: programme.shortName,
          level: tl(`level.${level}`),
          type: tl(`batchType.${type}`),
        })
      : level
        ? t('ready.titleLevel', { programme: programme.shortName, level: tl(`level.${level}`) })
        : t('ready.titleProgramme', { programme: programme.shortName })

  return (
    <section
      aria-labelledby={`${uid}-ready-label ${uid}-ready-title`}
      className="bg-yellow text-black"
    >
      <div className="container-page flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-11">
        <div className="flex min-w-0 flex-[1_1_28.75rem] flex-col gap-2">
          <p id={`${uid}-ready-label`} className="annot">
            {t('ready.label')}
          </p>
          <h2 id={`${uid}-ready-title`} className="text-title leading-[1.1]">
            {title}
          </h2>
          {batch && (
            <p className="text-base font-medium">{t('ready.starts', { date: batch.starts })}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {action && (
            <Button
              asChild
              size="lg"
              className="on-black bg-paper text-ink hover:bg-paper-sunken focus-visible:outline-black"
            >
              <a href={action.href}>
                {action.kind === 'enrol' ? t('ready.enrol') : t(ACTION_LABELS[action.kind])}
                <ArrowRight aria-hidden />
              </a>
            </Button>
          )}
          <Button
            asChild
            size="lg"
            variant="outline"
            className="border-black text-black hover:border-black hover:bg-black/8 focus-visible:outline-black"
          >
            <a href={contactLinks.advisor()}>{t('ready.advisor')}</a>
          </Button>
        </div>
      </div>
    </section>
  )
}
