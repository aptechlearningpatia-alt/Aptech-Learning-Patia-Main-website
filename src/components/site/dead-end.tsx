import type { CSSProperties, ReactNode } from 'react'

/**
 * A page that leads nowhere (not found, failed to load): a short label, the
 * heading, one sentence and the ways forward, beside the brand's route drawn
 * as a detour that never reaches its goal. The route draws itself once on load.
 */
export function DeadEnd({
  label,
  title,
  body,
  actions,
}: {
  label: string
  title: string
  body: string
  /** Buttons or links that lead somewhere useful. */
  actions: ReactNode
}) {
  return (
    <div className="container-page grid items-center gap-x-16 gap-y-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div className="max-w-2xl">
        <p className="annot mb-5 text-ink-soft">{label}</p>
        <h1 className="mb-6">{title}</h1>
        <p className="text-lede mb-10 text-ink-soft">{body}</p>
        <div className="flex flex-wrap gap-3">{actions}</div>
      </div>
      <Detour />
    </div>
  )
}

/** The route from the brand mark, wandering off before the goal ring. Decoration only. */
function Detour() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 320 240"
      className="mx-auto w-full max-w-xs text-ink sm:max-w-sm lg:max-w-md"
    >
      <circle cx="270" cy="52" r="24" className="fill-yellow" />
      <circle cx="270" cy="52" r="24" fill="none" stroke="currentColor" strokeWidth="8" />
      <circle cx="44" cy="196" r="14" fill="currentColor" />
      <path
        d="M44 196 C 44 120, 150 168, 168 112"
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
        strokeLinecap="round"
        className="animate-route [stroke-dasharray:1]"
      />
      <path
        d="M168 112 C 180 74, 236 92, 248 158"
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray="1 18"
        className="stagger opacity-60"
        style={{ '--i': 12 } as CSSProperties}
      />
    </svg>
  )
}
