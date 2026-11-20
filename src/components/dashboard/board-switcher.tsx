import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import type { SubjectTone } from '@/modules/catalog/tones'
import type { BoardChoice } from '@/modules/learning/board'

/**
 * "Your programmes": one pill per confirmed or completed enrolment, each
 * showing that enrolment's board (`/dashboard?enrolment=<reference>`). Only
 * shown when the learner has more than one.
 */
export async function BoardSwitcher({
  boards,
  current,
  tones,
}: {
  boards: BoardChoice[]
  /** The reference of the board on show. */
  current: string
  tones: Map<string, SubjectTone | undefined>
}) {
  const [t, tl] = await Promise.all([getTranslations('dashboard'), getTranslations('labels')])
  const detail = (b: BoardChoice) => (b.level ? tl(`level.${b.level}`) : b.batchCode)
  // Two enrolments of the same programme and level are told apart by their batch codes.
  const label = (b: BoardChoice) => {
    const same = boards.filter((o) => o.shortName === b.shortName && detail(o) === detail(b))
    return t('switcher.item', {
      name: b.shortName,
      detail:
        same.length > 1 && b.level ? [detail(b), b.batchCode].join(t('separator')) : detail(b),
    })
  }
  return (
    <nav aria-label={t('switcher.label')}>
      <ul className="flex flex-wrap gap-2">
        {boards.map((b) => (
          <li key={b.reference}>
            <Link
              href={`/dashboard?enrolment=${b.reference}`}
              aria-current={b.reference === current ? 'page' : undefined}
              data-tone={tones.get(b.reference)}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-rule-strong bg-paper-raised px-4 text-sm font-semibold text-ink hover:border-ink [&[aria-current]]:border-ink [&[aria-current]]:bg-ink [&[aria-current]]:text-paper-raised"
            >
              <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-tone" />
              {label(b)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
