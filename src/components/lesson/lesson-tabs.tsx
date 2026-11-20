'use client'

import {
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

import { cn } from '@/lib/utils'

/** One tab of the lesson page's "Lesson materials" card. */
export type LessonTab = {
  /** Stable key: the panel is `#lesson-<key>`, so a link to that address opens the tab. */
  key: string
  label: string
  /** The board's count chip (e.g. notes pages); `countLabel` is what a screen reader hears. */
  count?: number
  countLabel?: string
  panel: ReactNode
  /** False when the panel holds its own focus stop first (the notes viewer). */
  focusablePanel?: boolean
}

/** The address that opens one of the lesson tabs (e.g. "Ask a doubt" buttons elsewhere on the page). */
export const lessonTabHref = (key: string): string => `#lesson-${key}`

const SelectedTab = createContext<string | null>(null)

/** The key of the lesson tab on show, for panels that load only once they're opened. */
export function useSelectedLessonTab(): string | null {
  return useContext(SelectedTab)
}

/**
 * The lesson page's tabs (NX-Lesson board): a pill strip of ARIA tabs —
 * arrow keys, Home and End move between them and show the panel straight away
 * — over panels that stay mounted (hidden when not chosen), so a page of notes
 * or a half-written form survives switching. `#lesson-<key>` in the address
 * opens that tab (also when a link on the page changes it); choosing a tab
 * keeps it in the address, so a reload comes back to it.
 */
export function LessonTabs({ label, tabs }: { label: string; tabs: LessonTab[] }) {
  const [selected, setSelected] = useState(tabs[0]?.key ?? '')
  const strip = useRef<HTMLDivElement>(null)

  const keyFromHash = useCallback(
    () => tabs.find((tab) => window.location.hash === lessonTabHref(tab.key))?.key ?? null,
    [tabs],
  )

  useEffect(() => {
    const open = (scroll: boolean) => {
      const key = keyFromHash()
      if (!key) return
      setSelected(key)
      if (!scroll) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      requestAnimationFrame(() => {
        strip.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
        document.getElementById(`lesson-${key}-tab`)?.focus({ preventScroll: true })
      })
    }
    open(false)
    const onHash = () => open(true)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [keyFromHash])

  // Keeps the chosen tab in view in the strip (it scrolls sideways on phones).
  useEffect(() => {
    const tab = document.getElementById(`lesson-${selected}-tab`)
    const box = strip.current
    if (!tab || !box) return
    const t = tab.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    if (t.left < b.left) box.scrollLeft -= b.left - t.left + 8
    else if (t.right > b.right) box.scrollLeft += t.right - b.right + 8
  }, [selected])

  const choose = (key: string, focus: boolean) => {
    setSelected(key)
    const url = new URL(window.location.href)
    url.hash = key === tabs[0]?.key ? '' : lessonTabHref(key)
    window.history.replaceState(window.history.state, '', url)
    if (focus) document.getElementById(`lesson-${key}-tab`)?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const at = tabs.findIndex((tab) => tab.key === selected)
    const to =
      event.key === 'ArrowRight'
        ? (at + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1
    if (to < 0) return
    event.preventDefault()
    choose(tabs[to].key, true)
  }

  return (
    <SelectedTab.Provider value={selected}>
      <div
        ref={strip}
        role="tablist"
        aria-label={label}
        className="flex scroll-mt-24 gap-1.5 overflow-x-auto rounded-full border border-rule bg-paper p-1 [scrollbar-width:none]"
      >
        {tabs.map((tab) => {
          const on = tab.key === selected
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`lesson-${tab.key}-tab`}
              aria-controls={`lesson-${tab.key}`}
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(tab.key, false)}
              onKeyDown={onKeyDown}
              className={cn(
                'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-[1.125rem] text-[0.9375rem] font-semibold whitespace-nowrap transition-colors duration-150',
                on ? 'bg-yellow text-black' : 'text-ink hover:bg-paper-sunken',
              )}
            >
              {tab.label}
              {!!tab.count && (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      'inline-flex h-[1.375rem] min-w-[1.375rem] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums',
                      on ? 'bg-black text-yellow' : 'bg-paper-sunken text-ink dark:bg-rule',
                    )}
                  >
                    {tab.count}
                  </span>
                  {tab.countLabel && <span className="sr-only">({tab.countLabel})</span>}
                </>
              )}
            </button>
          )
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={`lesson-${tab.key}`}
          aria-labelledby={`lesson-${tab.key}-tab`}
          tabIndex={tab.focusablePanel === false ? undefined : 0}
          hidden={tab.key !== selected}
          className="scroll-mt-24 rounded-lg focus-visible:outline-offset-4"
        >
          {tab.panel}
        </div>
      ))}
    </SelectedTab.Provider>
  )
}
