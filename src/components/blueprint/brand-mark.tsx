import { cn } from '@/lib/utils'

/** The mark's geometry (a 32-unit square), shared with generated images. */
export const BRAND_MARK = {
  start: { cx: 7, cy: 25, r: 4 },
  route: 'M7 25 C 7 12, 25 20, 25 7',
  goal: { cx: 25, cy: 7, r: 4 },
} as const

/**
 * The brand mark: a route from a starting dot to a goal ring, in yellow. It
 * sits on black bands; the colour comes from `currentColor`.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={cn('size-8 shrink-0 text-yellow', className)}>
      <circle {...BRAND_MARK.start} fill="currentColor" />
      <path
        d={BRAND_MARK.route}
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle {...BRAND_MARK.goal} fill="none" stroke="currentColor" strokeWidth={3} />
    </svg>
  )
}
