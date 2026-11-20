import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import { cn } from '@/lib/utils'
import type { UnitState } from '@/modules/learning/practice'

const CHIP_TONE = {
  accepted: 'success',
  submitted: 'info',
  changes_requested: 'notice',
  not_started: 'outline',
  draft: 'outline',
  locked: 'dashed',
} as const satisfies Record<UnitState, string>

/**
 * Where a learner stands on a practice unit, as a chip. The words carry the
 * meaning; the marker repeats it (filled = done, hollow = waiting on the learner).
 */
export async function PracticeStatus({
  state,
  className,
}: {
  state: UnitState
  className?: string
}) {
  const t = await getTranslations('practice.state')
  return (
    <Chip tone={CHIP_TONE[state]} className={cn('whitespace-nowrap', className)}>
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0 rounded-full',
          state === 'accepted' || state === 'submitted' ? 'bg-current' : 'border border-current',
          state === 'locked' && 'hidden',
        )}
      />
      {t(state)}
    </Chip>
  )
}
