'use client'

import { ArrowRight, Check, MessageSquare } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { RefObject } from 'react'

import { contactLinks } from '@/components/site/contact-links'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  FINDER_PATH,
  FINDER_QUESTIONS,
  type FinderAnswers,
  finderBuilds,
  finderHref,
  type FinderPlan,
  type FinderReason,
} from '@/modules/catalog/finder'
import { planHref } from '@/modules/catalog/programmes'

import { SendPlanForm } from './send-plan-form'

const FACT =
  'flex flex-col gap-1 rounded-[1.125rem] border border-rule bg-paper-raised px-[1.125rem] py-4'
const FACT_VALUE = 'font-display text-[1.375rem] leading-[1.15] font-bold tracking-[-0.02em]'
const FACT_SUB = 'text-[0.8125rem] leading-snug text-ink/80'

/**
 * The finder's suggestion (board "RESULT"): programme, level, batch and next
 * start from live data, why it fits, what you'll build, a mentor, "Build this
 * plan" (the programme's plan with level, type and batch picked), then the
 * next step and "Send this plan to my WhatsApp". No prices.
 */
export function FinderResult({
  plan,
  answers,
  heading,
  animate,
  onChange,
  onRestart,
}: {
  plan: FinderPlan
  answers: FinderAnswers
  heading: RefObject<HTMLHeadingElement | null>
  animate: boolean
  onChange: () => void
  onRestart: () => void
}) {
  const t = useTranslations('finder')
  const tl = useTranslations('labels')
  const { programme, level, type, batch } = plan
  const separator = t('separator')
  const basedOn = FINDER_QUESTIONS.map((q) =>
    t(`questions.${q}.options.${answers[q]}.summary` as never),
  ).join(separator)
  const mentor = programme.mentor

  function reasonText(reason: FinderReason): string {
    const path = (r: { from: string; to: string | null }) =>
      r.to
        ? t('result.reasons.path', { from: r.from, to: r.to })
        : t('result.reasons.pathOne', { from: r.from })
    switch (reason.kind) {
      case 'goal':
        return t('result.reasons.goal', {
          goal: t(`questions.goal.options.${reason.goal}.phrase`),
          programme: reason.programme,
          path: path(reason),
        })
      case 'goalClosest':
        return reason.wanted
          ? t('result.reasons.goalClosestWanted', {
              wanted: reason.wanted,
              programme: reason.programme,
              path: path(reason),
            })
          : t('result.reasons.goalClosest', {
              goal: t(`questions.goal.options.${reason.goal}.title`),
              programme: reason.programme,
              path: path(reason),
            })
      case 'level':
        return t(`result.reasons.level.${reason.experience}`, {
          level: tl(`level.${reason.level}`),
          start: reason.start,
        })
      case 'levelLower':
      case 'levelHigher':
        return t(`result.reasons.${reason.kind}`, {
          wanted: tl(`level.${reason.wanted}`),
          level: tl(`level.${reason.level}`),
          programme: reason.programme,
          start: reason.start,
        })
      case 'schedule': {
        const { batch: b, who } = reason
        if (b.type !== 'weekend' && !b.evening)
          return t('result.reasons.fitPlain', {
            type: tl(`batchType.${b.type}`),
            days: b.dayList,
            time: b.time,
          })
        return t(`result.reasons.fit.${who}.${b.type}`, {
          days: b.dayList,
          count: b.perWeek,
          hours: b.hoursPerWeek,
        })
      }
      case 'scheduleOther':
        return t('result.reasons.scheduleOther', {
          wanted: t(`batchTypeLower.${reason.wanted}`),
          type: t(`batchTypeLower.${reason.type}`),
        })
      case 'scheduleNone':
        return t('result.reasons.scheduleNone', { type: t(`batchTypeLower.${reason.type}`) })
    }
  }

  return (
    <div
      className={cn(
        'grid items-start gap-4 min-[1100px]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]',
        animate && 'motion-safe:animate-[rise_350ms_var(--ease-out-quint)_both]',
      )}
    >
      <article
        aria-labelledby="finder-result-title"
        data-tone={programme.tone}
        className="on-black finder-glow flex flex-col gap-[1.625rem] rounded-3xl border border-black p-[clamp(1.375rem,3.5vw,2.75rem)] dark:border-rule"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p aria-hidden className="annot text-tone-deep">
            {t('result.label')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a
                href={finderHref(answers, { edit: true, anchor: 'finder' })}
                onClick={(event) => {
                  event.preventDefault()
                  onChange()
                }}
              >
                {t('result.change')}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a
                href={`${FINDER_PATH}#finder`}
                onClick={(event) => {
                  event.preventDefault()
                  onRestart()
                }}
              >
                {t('result.restart')}
              </a>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3.5">
          <span aria-hidden className="tone-stripe" />
          <h2 id="finder-result-title" ref={heading} tabIndex={-1} className="text-h2">
            <span className="sr-only">{t('result.titlePrefix')}</span>
            {programme.title}
          </h2>
          <p className="text-[0.9375rem] text-ink/80">
            {t('result.basedOn', { answers: basedOn })}
          </p>
        </div>

        <dl className="grid gap-2.5 min-[701px]:grid-cols-3">
          <div className={FACT}>
            <dt className="annot text-xs text-ink-soft">{t('result.level')}</dt>
            <dd className="flex flex-col gap-0.5">
              <span className={FACT_VALUE}>{tl(`level.${level}`)}</span>
              <span className={FACT_SUB}>
                {t('result.levelSub', { weeks: programme.weeks[level] })}
              </span>
            </dd>
          </div>
          <div className={FACT}>
            <dt className="annot text-xs text-ink-soft">{t('result.batch')}</dt>
            <dd className="flex flex-col gap-0.5">
              <span className={FACT_VALUE}>{tl(`batchType.${type}`)}</span>
              <span className={FACT_SUB}>
                {batch
                  ? t('result.batchSub', { days: batch.days, time: batch.time })
                  : t('result.noBatch')}
              </span>
            </dd>
          </div>
          <div className={FACT}>
            <dt className="annot text-xs text-ink-soft">{t('result.next')}</dt>
            <dd className="flex flex-col gap-0.5">
              <span className={FACT_VALUE}>{batch ? batch.starts : t('result.tba')}</span>
              {batch ? (
                <>
                  <span className={FACT_SUB}>
                    {batch.daysAway < 14
                      ? t('result.startsIn', { days: batch.daysAway })
                      : t('result.startsInWeeks', { weeks: Math.round(batch.daysAway / 7) })}
                  </span>
                  {batch.status === 'upcoming' && (
                    <span className={FACT_SUB}>{t('result.notOpenYet')}</span>
                  )}
                  <ViewerTime
                    instant={batch.firstClassAt}
                    batchTimeZone={batch.timezone}
                    className="text-xs text-ink-soft"
                  />
                </>
              ) : (
                <span className={FACT_SUB}>{t('result.askAdvisor')}</span>
              )}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-3">
          <h3 className="text-[1.375rem]">{t('result.why')}</h3>
          <ul className="flex flex-col gap-2.5">
            {plan.reasons.map((reason) => (
              <li key={reason.kind} className="flex items-start gap-3 text-base leading-[1.5]">
                <span
                  aria-hidden
                  className="inline-flex size-[1.625rem] shrink-0 items-center justify-center rounded-full bg-yellow text-black"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                {reasonText(reason)}
              </li>
            ))}
          </ul>
          {plan.internship && (
            <p className="pl-[2.375rem] text-sm leading-[1.5] text-ink-soft">
              {t('result.internship')}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-[1.375rem]">{t('result.builds')}</h3>
          <ul className="grid gap-2.5 min-[701px]:grid-cols-2">
            {finderBuilds(programme, level).map((build) => (
              <li
                key={build.n}
                className="rounded-[1rem] border border-rule bg-paper-raised px-4 py-3.5 text-[0.9375rem] leading-snug font-semibold"
              >
                {build.project}
                <span className="mt-[3px] block text-xs font-normal text-ink-soft">
                  {t(build.capstone ? 'result.buildCapstone' : 'result.buildPhase', {
                    n: build.n,
                  })}
                  {separator}
                  {t('result.reviewed')}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3.5 border-t border-rule pt-[1.375rem]">
          {mentor && (
            <div className="flex items-center gap-3">
              {mentor.photo && (
                <Image
                  src={mentor.photo.url}
                  alt=""
                  width={48}
                  height={48}
                  sizes="48px"
                  className="size-12 rounded-full border-2 border-tone bg-paper-sunken object-cover"
                />
              )}
              <p className="flex flex-col gap-0.5 text-sm">
                <span className="text-ink/80">{t('result.mentorLead')}</span>
                <span className="text-[0.9375rem] font-bold">
                  {mentor.name}
                  <span className="font-normal text-ink/80">
                    {separator}
                    {mentor.years != null
                      ? t('result.mentorRole', { role: mentor.headline, years: mentor.years })
                      : mentor.headline}
                  </span>
                </span>
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild>
              <Link href={planHref(programme.slug, { level, type, batch: batch?.code ?? null })}>
                {t('result.buildPlan')}
              </Link>
            </Button>
            <Link
              href={programme.href}
              className="inline-flex items-center gap-1 text-[0.9375rem] font-bold underline underline-offset-4"
            >
              {t('result.fullProgramme')}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      </article>

      <div className="flex min-w-0 flex-col gap-4">
        <NextStep />
        <SendPlanForm answers={answers} />
      </div>
    </div>
  )
}

/** "Your next step": a free call with an advisor about this plan. */
function NextStep() {
  const t = useTranslations('finder.next')
  return (
    <section
      aria-labelledby="finder-next-title"
      className="flex flex-col gap-[1.125rem] rounded-[2rem] border border-rule bg-paper-raised p-[clamp(1.375rem,3vw,2rem)]"
    >
      <p className="annot text-ink-soft">{t('label')}</p>
      <h2 id="finder-next-title" className="text-[1.875rem] leading-[1.15]">
        {t('title')}
      </h2>
      <div className="grid gap-3">
        <div className="flex flex-col gap-3 rounded-[1.375rem] border border-rule bg-paper p-[1.125rem]">
          <span
            aria-hidden
            className="inline-flex size-10 items-center justify-center rounded-[0.75rem] bg-black text-yellow dark:bg-paper-sunken"
          >
            <MessageSquare className="size-5" />
          </span>
          <p className="text-sm leading-normal text-ink-soft">{t('call')}</p>
          <Button asChild className="mt-auto h-12 px-4 whitespace-normal">
            <Link href={contactLinks.advisor()}>{t('callAction')}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
