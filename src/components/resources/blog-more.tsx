'use client'

import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react'

type MoreState = { expanded: boolean; expand: () => void }

const MoreContext = createContext<MoreState>({ expanded: true, expand: () => {} })

/**
 * Holds whether the blog's extra articles are shown. It starts closed for
 * every filter (`resetKey`) unless the address asked for all of them
 * (`initiallyExpanded`, the no-JS path of "Show N more articles").
 */
export function BlogMoreProvider({
  resetKey,
  initiallyExpanded,
  children,
}: {
  resetKey: string
  initiallyExpanded: boolean
  children: ReactNode
}) {
  const [state, setState] = useState({ key: resetKey, expanded: initiallyExpanded })
  const expanded = state.key === resetKey && state.expanded
  return (
    <MoreContext value={{ expanded, expand: () => setState({ key: resetKey, expanded: true }) }}>
      {children}
    </MoreContext>
  )
}

/** "Showing 7 of 10 articles": a polite status that follows the filter and "Show more". */
export function BlogShowing({
  collapsed,
  expanded,
  className,
}: {
  collapsed: string
  expanded: string
  className?: string
}) {
  const more = useContext(MoreContext)
  return (
    <p role="status" className={className}>
      {more.expanded ? expanded : collapsed}
    </p>
  )
}

/**
 * The articles behind "Show N more articles" (`children`). The button is a
 * link to the same page with every article listed (`href`), so it works
 * without JavaScript; with it, the cards appear in place and the first new
 * one takes focus.
 */
export function BlogMore({
  href,
  label,
  buttonClassName,
  children,
}: {
  href: string
  label: string
  buttonClassName?: string
  children: ReactNode
}) {
  const { expanded, expand } = useContext(MoreContext)
  const list = useRef<HTMLDivElement>(null)
  const focusFirst = useRef(false)

  useEffect(() => {
    if (!expanded || !focusFirst.current) return
    focusFirst.current = false
    list.current?.querySelector<HTMLElement>('a[href]')?.focus()
  }, [expanded])

  if (expanded) {
    return (
      <div ref={list} id="more-articles" className="scroll-mt-28">
        {children}
      </div>
    )
  }
  return (
    <div className="mt-7 flex justify-center">
      <a
        href={href}
        className={buttonClassName}
        onClick={(event) => {
          event.preventDefault()
          focusFirst.current = true
          expand()
        }}
      >
        {label}
      </a>
    </div>
  )
}
