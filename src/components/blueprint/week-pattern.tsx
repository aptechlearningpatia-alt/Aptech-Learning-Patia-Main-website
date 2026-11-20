import { getTranslations } from 'next-intl/server'

import type { Format } from '@/i18n/format'
import { type Weekday, WEEKDAYS } from '@/lib/time'
import { cn } from '@/lib/utils'

/**
 * Seven small squares, Mon to Sun, filled in the current tone on class days:
 * the batch's weekly rhythm at a glance.
 */
export async function WeekPattern({
  weekdays,
  format,
  className,
}: {
  weekdays: Weekday[]
  format: Format
  className?: string
}) {
  const t = await getTranslations('batch')
  const narrow = new Intl.DateTimeFormat(format.intl, { weekday: 'narrow', timeZone: 'UTC' })
  return (
    <span
      role="img"
      aria-label={`${t('weekPattern')}: ${format.days(weekdays)}`}
      className={cn('inline-flex gap-1', className)}
    >
      {WEEKDAYS.map((day, i) => {
        const on = weekdays.includes(day)
        return (
          <span
            key={day}
            aria-hidden
            className={cn(
              'flex size-6 items-center justify-center rounded-[0.3rem] text-[0.75rem] font-bold',
              on ? 'bg-tone text-tone-ink' : 'border border-rule text-ink-soft',
            )}
          >
            {narrow.format(new Date(Date.UTC(2026, 10, 2 + i)))}
          </span>
        )
      })}
    </span>
  )
}
