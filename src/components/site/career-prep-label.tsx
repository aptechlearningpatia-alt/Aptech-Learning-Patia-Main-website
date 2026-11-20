import { getTranslations } from 'next-intl/server'

import type { CareerPrepView } from '@/modules/learning/career-prep'
import { isCountedPrepItem } from '@/modules/learning/rules'

/** How an item reads: "Reviewed", "In review", "3 of 5 projects", "2 of 5" or "Not started". */
export async function CareerPrepLabel({
  view,
}: {
  view: Pick<CareerPrepView, 'item' | 'status' | 'count' | 'goal'>
}) {
  const t = await getTranslations('careerPrep')
  if (isCountedPrepItem(view.item) && view.goal !== null)
    return (
      <>
        {t(`count.${view.item as 'portfolio' | 'mock_interviews'}`, {
          count: view.count ?? 0,
          goal: view.goal,
        })}
      </>
    )
  return <>{t(`status.${view.status}`)}</>
}
