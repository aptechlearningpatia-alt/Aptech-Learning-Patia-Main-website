import type { AssistantContext } from '@/modules/catalog/assistant'
import { fromBasicsLevel, levelSpans, type ProgrammeSummary } from '@/modules/catalog/programmes'
import type { BatchTiming } from '@/modules/catalog/timings'

import { SiteFloating } from './site-assistant'

/**
 * Ways to reach a person or get an answer from any page, floating bottom
 * right (D102): talk to an advisor (the call request opens on the page),
 * WhatsApp when a number is set, and the Programme Assistant. The layout
 * leaves them out on pages with their own floating buttons (the home page,
 * programme pages: ownChromeRoutes).
 */
export function FloatingActions({
  programmes,
  timings,
}: {
  programmes: ProgrammeSummary[]
  timings: BatchTiming[]
}) {
  const assistant: AssistantContext = {
    programmes: programmes.map((p) => ({
      slug: p.slug,
      title: p.title,
      shortName: p.shortName,
      tagline: p.tagline,
      projects: p.phases.map((phase) => phase.project),
      hasBeginner: fromBasicsLevel(p.levels) !== null,
    })),
    levelSpans: levelSpans(programmes),
    batchTypes: timings.map((row) => row.batchType),
  }
  return <SiteFloating assistant={assistant} />
}
