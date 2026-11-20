'use client'

import { CircleCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { type Level, LEVELS } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

import { ProgrammeHead } from './head'
import { useProgramme } from './programme-state'

/** The little level meter in each card's corner: one, two or three bars. */
const BARS = ['h-2.5', 'h-[1.0625rem]', 'h-6']

/**
 * "Choose your starting point": the levels the programme offers as cards of
 * one height (M37), each with who it is for, what to know before starting, and
 * its weeks and phases. Picking one rearranges the curriculum (one level for
 * the page, D68). Native radios in a GET form (`?level=`), so it also works without
 * JavaScript ("Show this level" appears only then).
 */
export function LevelPicker({
  action,
  tone,
  levels,
}: {
  /** Where the form goes without JavaScript: this page at #levels (the level is added as ?level=). */
  action: string
  tone: SubjectTone
  levels: { level: Level; weeks: number; phases: number }[]
}) {
  const t = useTranslations('programme.levels')
  const tl = useTranslations('labels')
  const { level: chosen, setLevel } = useProgramme()
  const current = chosen ?? levels[0]?.level

  return (
    <section
      id="levels"
      aria-labelledby="levels-title"
      data-tone={tone}
      className="pt-[6.5rem] pb-10"
    >
      <div className="container-page flex flex-col gap-9">
        <ProgrammeHead id="levels-title" label={t('label')} title={t('title')} aside={t('lede')} />
        {/* With JavaScript the level applies at once; without it, "Show this level" submits. */}
        <form method="get" action={action} onSubmit={(event) => event.preventDefault()}>
          <fieldset>
            <legend className="sr-only">{t('group')}</legend>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(16.25rem,1fr))] items-stretch gap-3.5">
              {levels.map(({ level, weeks, phases }) => {
                const n = LEVELS.indexOf(level) + 1
                const on = level === current
                return (
                  <label
                    key={level}
                    className="relative flex cursor-pointer rounded-[1.5rem] has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
                  >
                    <input
                      type="radio"
                      name="level"
                      value={level}
                      checked={on}
                      onChange={() => setLevel(level)}
                      aria-labelledby={`level-${level}-name`}
                      aria-describedby={`level-${level}-who level-${level}-pre level-${level}-length`}
                      className="sr-only"
                    />
                    <span
                      data-tone={tone}
                      className={cn(
                        'flex w-full flex-col gap-3 rounded-[1.5rem] border-2 p-6 text-left transition-colors duration-200',
                        on
                          ? 'on-black border-tone bg-paper text-ink dark:bg-paper-sunken'
                          : 'border-rule bg-paper-raised text-ink hover:border-rule-strong',
                      )}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span className="annot flex items-center gap-1.5 text-ink-soft">
                          {on && <CircleCheck aria-hidden className="size-4 text-tone-deep" />}
                          {t('number', { n })}
                        </span>
                        <span aria-hidden className="flex items-end gap-1">
                          {BARS.map((height, b) => (
                            <span
                              key={height}
                              className={cn(
                                'w-2 rounded-[0.1875rem]',
                                height,
                                b < n ? 'bg-tone' : on ? 'bg-ink/18' : 'bg-rule',
                              )}
                            />
                          ))}
                        </span>
                      </span>
                      <span
                        id={`level-${level}-name`}
                        className="font-display text-[1.875rem] leading-none font-bold tracking-[-0.02em]"
                      >
                        {tl(`level.${level}`)}
                      </span>
                      <span id={`level-${level}-who`} className="text-[0.9375rem] leading-[1.5]">
                        {t(`who.${level}`)}
                      </span>
                      <span
                        id={`level-${level}-pre`}
                        className="text-[0.8125rem] leading-[1.5] text-ink-soft"
                      >
                        <span className="annot text-xs">{t('before')}</span> {t(`pre.${level}`)}
                      </span>
                      <span
                        id={`level-${level}-length`}
                        className="mt-auto pt-1 text-sm font-semibold"
                      >
                        {t('length', { weeks, phases })}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          <noscript>
            <Button type="submit" variant="outline" className="mt-4">
              {t('show')}
            </Button>
          </noscript>
        </form>
      </div>
    </section>
  )
}
