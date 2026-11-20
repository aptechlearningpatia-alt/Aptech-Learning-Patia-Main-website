import { cn } from '@/lib/utils'

/**
 * A span drawn as a range: ●──── label ────●. Used for real lengths (course
 * weeks, batch dates). The line draws itself in when scrolled into view.
 */
export function Dimension({
  label,
  className,
  animate = 'view',
}: {
  label: string
  className?: string
  /** 'load' draws on page load, 'view' as it scrolls in, 'none' never. */
  animate?: 'load' | 'view' | 'none'
}) {
  const motion =
    animate === 'load'
      ? 'animate-draw [animation-delay:500ms]'
      : animate === 'view'
        ? 'draw-on-view'
        : ''
  return (
    <div className={cn('flex items-center gap-2 text-current', className)}>
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
      <span aria-hidden className={cn('h-px flex-1 origin-right bg-current', motion)} />
      <span className="annot shrink-0 px-1 whitespace-nowrap">{label}</span>
      <span aria-hidden className={cn('h-px flex-1 origin-left bg-current', motion)} />
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
    </div>
  )
}
