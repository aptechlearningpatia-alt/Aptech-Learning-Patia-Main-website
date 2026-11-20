'use client'

import { ArrowRight } from 'lucide-react'
import Form from 'next/form'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { Chip } from '@/components/blueprint/chip'
import { contactLinks } from '@/components/site/contact-links'
import { useOffer } from '@/components/site/offer-context'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  FEW_SEATS,
  type PlanBatch,
  type ProgrammePlan,
  selectionParams,
} from '@/modules/catalog/plan'
import {
  enrolPlanHref,
  enrolStepBase,
  type Level,
  type PlanParams,
  planHref,
} from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import { isEnrollable, levelBatches, resolveEnrolPlan } from '@/modules/enrollment/flow'
import { offerMoney } from '@/modules/payments/offer-money'

import { EnrolSummary } from './summary'
import { ENROL_TITLE, EnrolCard, EnrolNav, NEXT_PILL, OPTION, OPTION_LINK } from './shell'

type ProgrammeLink = { slug: string; title: string; tone: SubjectTone }

const subscribe = () => () => {}

/** A link under a batch card (outside its label: no interactive content inside a label). */
const ROW_LINK =
  'inline-flex min-h-11 items-center self-start text-sm font-semibold underline decoration-tone decoration-2 underline-offset-4'

/** A dashed card for "nothing to pick here", with a way to ask about it. */
function EmptyCard({ text, ask, href }: { text: string; ask: string; href: string }) {
  return (
    <p className="rounded-[1.125rem] border border-dashed border-rule-strong p-4 text-ink-soft">
      {text}{' '}
      <a href={href} className="font-semibold text-ink underline">
        {ask}
      </a>
    </p>
  )
}

/**
 * Step 1 of enrolling (M25): programme, level and batch, with the plan's fee
 * beside it; a GET form that works without JavaScript; only open batches can
 * be picked (full and not-yet-open ones are listed with the waitlist or a
 * "get notified" link). The programmes are links to their own step 1.
 */
export function PlanStep({
  programme,
  programmes,
  plan,
  initial,
  notice,
}: {
  programme: ProgrammeLink
  programmes: ProgrammeLink[]
  plan: ProgrammePlan
  /** The plan resolved on the server (the address's level, type and batch). */
  initial: PlanParams
  /** The requested batch couldn't be picked: another one was ('moved') or none ('unavailable'). */
  notice: 'moved' | 'unavailable' | null
}) {
  const t = useTranslations('enrol')
  const tl = useTranslations('labels')
  const offer = useOffer()
  const uid = useId()
  const [request, setRequest] = useState<PlanParams>(initial)
  const [showNotice, setShowNotice] = useState(notice !== null)
  const changed = useRef(false)
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const selection = useMemo(() => resolveEnrolPlan(plan, request), [plan, request])
  const batches = levelBatches(plan.batches, selection.level)
  const levelInfo = plan.levels.find((l) => l.level === selection.level) ?? null
  const picked = selection.batch

  // The address follows the plan once the learner changes it (no new history entry).
  useEffect(() => {
    if (!changed.current) return
    window.history.replaceState(null, '', enrolPlanHref(programme.slug, selectionParams(selection)))
  }, [programme.slug, selection])

  const pickLevel = (level: Level) => {
    changed.current = true
    setShowNotice(false)
    setRequest({ level, type: selection.type, batch: null })
  }
  const pickBatch = (b: PlanBatch) => {
    changed.current = true
    setShowNotice(false)
    setRequest({ level: selection.level, type: null, batch: b.code.toLowerCase() })
  }

  const levelLine = (l: ProgrammePlan['levels'][number]) =>
    offer
      ? t('plan.levelOffer', { weeks: l.weeks })
      : l.fee === null
        ? t('plan.levelNoBatch', { weeks: l.weeks })
        : t(l.feeVaries ? 'plan.levelFeeFrom' : 'plan.levelFee', { weeks: l.weeks, fee: l.fee })

  const seats = (b: PlanBatch) => {
    if (b.status === 'full')
      return (
        <Chip tone="neutral">
          <span aria-hidden className="hatch size-2 shrink-0 rounded-[2px] border border-current" />
          {t('plan.full')}
        </Chip>
      )
    if (b.status === 'upcoming') return <Chip tone="outline">{t('plan.upcoming')}</Chip>
    return b.seatsLeft <= FEW_SEATS ? (
      <Chip tone="notice">{t('plan.fewSeats', { count: b.seatsLeft })}</Chip>
    ) : null
  }

  return (
    <>
      <EnrolCard tone={programme.tone}>
        <h1 id="enrol-title" className={ENROL_TITLE}>
          {t('plan.title')}
        </h1>
        {showNotice && (
          <p
            role="status"
            className="rounded-[0.875rem] bg-saffron-wash px-4 py-3 text-[0.9375rem]"
          >
            {t('plan.moved', { picked: notice === 'moved' ? 'yes' : 'no' })}
          </p>
        )}
        <nav aria-labelledby={`${uid}-programme`} className="flex flex-col gap-5">
          <p id={`${uid}-programme`} className="annot text-ink-soft">
            {t('plan.programme')}
          </p>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(13.75rem,1fr))] gap-2.5">
            {programmes.map((p) => (
              <li key={p.slug}>
                <Link
                  href={enrolPlanHref(p.slug, { level: selection.level, type: selection.type })}
                  aria-current={p.slug === programme.slug ? 'page' : undefined}
                  className={OPTION_LINK}
                >
                  <span aria-hidden data-tone={p.tone} className="tone-stripe w-[1.625rem]" />
                  <span className="font-bold">{p.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <Form action={enrolStepBase(programme.slug, 'details')} className="flex flex-col gap-5">
          <fieldset className="min-w-0">
            <legend className="annot mb-5 text-ink-soft">{t('plan.level')}</legend>
            {plan.levels.length ? (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2.5">
                {plan.levels.map((l) => {
                  const id = `${uid}-${l.level}`
                  return (
                    <label key={l.level} className={OPTION}>
                      <input
                        type="radio"
                        name="level"
                        value={l.level}
                        checked={selection.level === l.level}
                        onChange={() => pickLevel(l.level)}
                        className="sr-only"
                        aria-labelledby={`${id}-name`}
                        aria-describedby={`${id}-desc`}
                      />
                      <span id={`${id}-name`} className="font-bold">
                        {tl(`level.${l.level}`)}
                      </span>
                      <span id={`${id}-desc`} className="flex flex-col gap-1.5">
                        <span className="text-[0.8125rem] text-ink-soft">
                          {t(`plan.who.${l.level}`)}
                        </span>
                        <span className="text-sm font-semibold">{levelLine(l)}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            ) : (
              <EmptyCard
                text={t('plan.noLevels')}
                ask={t('plan.askNext')}
                href={contactLinks.course(programme.slug)}
              />
            )}
          </fieldset>

          {plan.levels.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="annot mb-5 text-ink-soft">{t('plan.batch')}</legend>
              {batches.length ? (
                <ul className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2.5">
                  {batches.map((b) => {
                    const id = `${uid}-${b.code}`
                    return (
                      <li
                        key={b.code}
                        data-code={b.code.toLowerCase()}
                        className="flex flex-col gap-1.5"
                      >
                        <label className={cn(OPTION, 'h-full')}>
                          <input
                            type="radio"
                            name="batch"
                            value={b.code.toLowerCase()}
                            disabled={!isEnrollable(b)}
                            checked={picked?.code === b.code}
                            onChange={() => pickBatch(b)}
                            className="sr-only"
                            aria-labelledby={`${id}-type`}
                            aria-describedby={`${id}-when ${id}-seats`}
                          />
                          <span className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                            <span id={`${id}-type`} className="font-bold">
                              {tl(`batchType.${b.type}`)}
                            </span>
                            <span id={`${id}-seats`}>{seats(b)}</span>
                          </span>
                          <span id={`${id}-when`} className="flex flex-col gap-1.5">
                            <span className="text-sm">
                              {t.rich('plan.schedule', {
                                days: b.days,
                                time: b.time,
                                // The time range never breaks inside ("7:00 – / 9:00 pm").
                                nowrap: (chunks) => (
                                  <span className="whitespace-nowrap">{chunks}</span>
                                ),
                              })}
                            </span>
                            <ViewerTime
                              instant={b.firstClassAt}
                              batchTimeZone={b.timezone}
                              className="text-[0.8125rem] text-ink-soft"
                            />
                            <span className="text-[0.8125rem] text-ink-soft">
                              {t('plan.starts', { date: b.starts })}
                            </span>
                          </span>
                        </label>
                        {b.status === 'full' && (
                          <a
                            href={contactLinks.waitlist(programme.slug, b.code)}
                            className={ROW_LINK}
                          >
                            {t('plan.waitlist')}
                          </a>
                        )}
                        {b.status === 'upcoming' && (
                          <a
                            href={contactLinks.notify(programme.slug, b.code)}
                            className={ROW_LINK}
                          >
                            {t('plan.notify')}
                          </a>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <EmptyCard
                  text={t('plan.noBatch')}
                  ask={t('plan.askNext')}
                  href={contactLinks.course(programme.slug)}
                />
              )}
              {batches.length > 0 && !picked && (
                <p className="mt-2.5 text-sm text-ink-soft">{t('plan.noneOpen')}</p>
              )}
            </fieldset>
          )}

          {!hydrated && (
            <Button
              type="submit"
              variant="outline"
              formAction={enrolPlanHref(programme.slug)}
              className="self-start"
            >
              {t('plan.show')}
            </Button>
          )}
          <EnrolNav
            back={{
              href: planHref(programme.slug, selectionParams(selection)),
              label: t('steps.back'),
            }}
          >
            <Button type="submit" variant="accent" disabled={!picked} className={NEXT_PILL}>
              {t('steps.continue')}
              <ArrowRight aria-hidden />
            </Button>
          </EnrolNav>
        </Form>
      </EnrolCard>
      <EnrolSummary
        title={programme.title}
        tone={programme.tone}
        kind="programme"
        level={selection.level}
        weeks={levelInfo?.weeks ?? null}
        batch={picked}
        money={
          picked
            ? offer
              ? offerMoney(offer.was, t('offerName'))
              : { fee: picked.fee, discount: null, due: { kind: 'dueToday', amount: picked.fee } }
            : null
        }
        notice={picked ? null : t('plan.noneOpen')}
        status={
          picked && selection.level
            ? t('plan.status', {
                programme: programme.title,
                level: tl(`level.${selection.level}`),
                type: tl(`batchType.${picked.type}`),
                date: picked.starts,
                fee: offer ? '₹0' : picked.fee,
              })
            : t('plan.noneOpen')
        }
      />
    </>
  )
}
