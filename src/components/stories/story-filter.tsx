'use client'

import { useTranslations } from 'next-intl'
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react'

import { cn } from '@/lib/utils'
import type { SubjectTone } from '@/modules/catalog/tones'

/** One filter button: every programme, or one programme (by slug). */
export type StoryFilterOption = { id: string; name: string; tone: SubjectTone | null }

const ALL = 'all'

type FilterState = {
  current: string
  setCurrent: (id: string) => void
  /** Position of each visible story among the visible ones (by its index on the page), for alternating looks. */
  visibleIndex: Map<number, number>
  /** Whether at least one mentor matches the current programme. */
  mentorMatch: boolean
}

const FilterContext = createContext<FilterState | null>(null)

function useFilter(): FilterState {
  const state = useContext(FilterContext)
  if (!state) throw new Error('Story filter parts must be inside <StoryFilterProvider>.')
  return state
}

/** Whether something tagged with `programme` shows under the filter `current`. */
const matches = (current: string, programme: string | null) =>
  current === ALL || programme === current

/**
 * The Stories page's programme filter (M31): one state shared by the filter
 * buttons in the hero, the story list and the mentor cards. `stories` and
 * `mentors` give the programme slug of each, in page order. Without
 * JavaScript every story and mentor shows.
 */
export function StoryFilterProvider({
  stories,
  mentors,
  children,
}: {
  stories: (string | null)[]
  mentors: string[]
  children: ReactNode
}) {
  const [current, setCurrent] = useState(ALL)
  const value = useMemo<FilterState>(() => {
    const visibleIndex = new Map<number, number>()
    stories.forEach((programme, index) => {
      if (matches(current, programme)) visibleIndex.set(index, visibleIndex.size)
    })
    return {
      current,
      setCurrent,
      visibleIndex,
      mentorMatch: mentors.some((programme) => matches(current, programme)),
    }
  }, [current, stories, mentors])
  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
}

/** The pressed-state pills: "All programmes" and one per programme, each with its colour dot. */
export function StoryFilterButtons({
  options,
  label,
}: {
  options: StoryFilterOption[]
  label: string
}) {
  const { current, setCurrent } = useFilter()
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 pt-2.5">
      {options.map((option) => {
        const pressed = option.id === current
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => setCurrent(option.id)}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-[1.125rem] text-[0.9375rem] font-semibold transition-colors',
              pressed
                ? 'border-ink bg-ink text-paper-raised'
                : 'border-rule bg-paper-raised text-ink hover:border-rule-strong',
            )}
          >
            <span
              aria-hidden
              data-tone={option.tone ?? undefined}
              className={cn('size-2.5 rounded-full', option.tone ? 'bg-tone' : 'bg-yellow')}
            />
            {option.name}
          </button>
        )
      })}
    </div>
  )
}

/**
 * One story in the list. Visible stories alternate a black card (photo on
 * the left) and a white card (photo on the right), as on the board.
 */
export function FilteredStory({
  id,
  index,
  children,
}: {
  id: string
  /** Its position in the page's story list (the order given to the provider). */
  index: number
  children: ReactNode
}) {
  const { visibleIndex } = useFilter()
  const position = visibleIndex.get(index)
  const black = (position ?? index) % 2 === 0
  return (
    <li id={id} hidden={position === undefined} className="flex">
      <article
        aria-labelledby={`${id}-title`}
        className={cn(
          'group flex w-full flex-col overflow-hidden rounded-[2rem] border lg:flex-row',
          black
            ? 'on-black border-black bg-paper text-ink dark:border-rule'
            : 'border-rule bg-paper-raised lg:flex-row-reverse',
        )}
      >
        {children}
      </article>
    </li>
  )
}

/** A mentor card, shown when it matches the filter (all of them when none does). */
export function FilteredMentor({
  programme,
  children,
}: {
  programme: string
  children: ReactNode
}) {
  const { current, mentorMatch } = useFilter()
  return (
    <li hidden={mentorMatch && !matches(current, programme)} className="flex">
      {children}
    </li>
  )
}

/**
 * The live message under the list: "No <programme> stories yet." when the
 * chosen programme has none. It stays in the page (empty) so screen readers
 * announce it when it appears.
 */
export function NoStoriesForFilter({ options }: { options: StoryFilterOption[] }) {
  const t = useTranslations('stories')
  const { current, visibleIndex } = useFilter()
  const name = options.find((option) => option.id === current)?.name
  const empty = current !== ALL && visibleIndex.size === 0 && name
  return (
    <div role="status">
      {empty && (
        <div className="flex flex-col gap-2.5 rounded-[1.75rem] border-[1.5px] border-dashed border-rule bg-paper-raised p-8">
          <p className="font-display text-[1.625rem] leading-[1.1] font-bold tracking-[-0.02em]">
            {t('noneFor', { programme: name })}
          </p>
          <p className="max-w-[40rem] leading-[1.6] text-ink-soft">{t('noneForLede')}</p>
        </div>
      )}
    </div>
  )
}
