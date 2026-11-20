import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'
import type { DisplayStatus } from '@/modules/batches/rules'

import { Chip } from './chip'

const CHIP_TONE = {
  open: 'success',
  upcoming: 'outline',
  full: 'neutral',
  closed: 'dashed',
  cancelled: 'danger',
} as const

/**
 * Batch availability as a chip. The words always carry the meaning; the
 * marker repeats it: open = green dot, upcoming = hollow dot, full = hatched
 * square, closed = dashed outline, cancelled = struck through in red.
 */
export async function StatusMark({
  status,
  className,
}: {
  status: DisplayStatus
  className?: string
}) {
  const t = await getTranslations('status')
  const label = status === 'open' ? t('openLong') : t(status)
  return (
    <Chip
      tone={CHIP_TONE[status]}
      className={cn(status === 'cancelled' && 'line-through', className)}
    >
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0',
          status === 'open' && 'rounded-full bg-success',
          status === 'upcoming' && 'rounded-full border border-current',
          status === 'full' && 'hatch rounded-[2px] border border-current',
          (status === 'closed' || status === 'cancelled') && 'hidden',
        )}
      />
      {label}
    </Chip>
  )
}
