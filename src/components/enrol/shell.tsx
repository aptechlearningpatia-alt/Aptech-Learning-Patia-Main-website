import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import type { SubjectTone } from '@/modules/catalog/tones'
import { ENROL_STEPS, type EnrolStep } from '@/modules/enrollment/flow'

/** The page frame of every enrol step: the step list (when there is one) and the card + summary row. */
export function EnrolLayout({ step, children }: { step: EnrolStep | null; children: ReactNode }) {
  return (
    <div className="container-page flex flex-col gap-7 pt-10 pb-20">
      {step && <EnrolSteps current={step} />}
      <div className="flex flex-wrap items-start gap-6">{children}</div>
    </div>
  )
}

/**
 * "01 Plan · 02 Details · 03 Payment · 04 Done" (board stepper): the bars up
 * to the current step are yellow and its bar draws in; the current step is
 * bold and marked for screen readers; finished steps are ink (not muted) and
 * carry a hidden "(completed)".
 */
export function EnrolSteps({ current }: { current: EnrolStep }) {
  const t = useTranslations('enrol.steps')
  const at = ENROL_STEPS.indexOf(current)
  return (
    <ol aria-label={t('label')} className="grid grid-cols-4 gap-2">
      {ENROL_STEPS.map((step, i) => {
        const done = i < at
        const now = i === at
        return (
          <li
            key={step}
            aria-current={now ? 'step' : undefined}
            className="flex min-w-0 flex-col gap-2"
          >
            <span
              aria-hidden
              className={cn(
                'h-1.5 rounded-full',
                i <= at ? 'bg-yellow' : 'bg-rule',
                now && 'origin-left motion-safe:animate-draw',
              )}
            />
            <span
              className={cn(
                'flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8125rem] sm:gap-x-2 sm:text-sm',
                now
                  ? 'font-bold text-ink'
                  : done
                    ? 'font-medium text-ink'
                    : 'font-medium text-ink-soft',
              )}
            >
              <span aria-hidden className="annot">{`0${i + 1}`}</span>
              {t(step)}
              {done && <span className="sr-only"> {t('completed')}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** The white card a step's content sits on, named by the page's h1 (#enrol-title). */
export function EnrolCard({ tone, children }: { tone: SubjectTone | null; children: ReactNode }) {
  return (
    <section
      aria-labelledby="enrol-title"
      data-tone={tone ?? undefined}
      className="flex min-w-0 flex-[3_1_35rem] flex-col gap-5 rounded-[1.75rem] border border-rule bg-paper-raised p-[clamp(1.375rem,3vw,2.25rem)]"
    >
      {children}
    </section>
  )
}

/** The h1 of every step: Bricolage 34px, the board's size (not the site's h1 scale). */
export const ENROL_TITLE = 'text-[2.125rem] leading-[1.15]'

/** The board's 50px pills: "Back" (ink outline) and the step's yellow main action. */
export const BACK_PILL = 'h-[3.125rem] border-ink px-[1.375rem] text-sm'
export const NEXT_PILL = 'h-[3.125rem] gap-1.5 px-[1.625rem] text-sm font-bold'

/** The row closing a step: "Back" on the left, the step's main action (children) on the right. */
export function EnrolNav({
  back,
  children,
}: {
  back: { href: string; label: string } | null
  children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-3">
      {back ? (
        <Link
          href={back.href}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] bg-paper-raised font-semibold text-ink transition-[translate] duration-150 motion-safe:hover:-translate-y-0.5',
            BACK_PILL,
          )}
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {back.label}
        </Link>
      ) : (
        <span aria-hidden />
      )}
      {children}
    </div>
  )
}

/** A choice card around a visually hidden radio (board `.opt`): ink ring + yellow tint when picked, dashed when disabled. */
export const OPTION =
  'relative flex cursor-pointer flex-col gap-1.5 rounded-[1.125rem] border-2 border-rule bg-paper-raised p-[1.125rem] text-[0.9375rem] leading-[1.2] text-ink transition-colors duration-150 hover:border-rule-strong has-[:checked]:border-ink has-[:checked]:bg-saffron-wash has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-focus has-[:disabled]:cursor-not-allowed has-[:disabled]:border-dashed has-[:disabled]:border-rule-strong has-[:disabled]:bg-paper'

/** The same card as a link (step 1's programmes): picked = aria-current="page". Focus ring = the global one. */
export const OPTION_LINK =
  'flex h-full flex-col gap-1.5 rounded-[1.125rem] border-2 border-rule bg-paper-raised p-[1.125rem] text-[0.9375rem] leading-[1.2] text-ink no-underline transition-colors duration-150 hover:border-rule-strong aria-[current=page]:border-ink aria-[current=page]:bg-saffron-wash'
