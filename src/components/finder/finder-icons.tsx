import {
  Award,
  BriefcaseBusiness,
  CalendarDays,
  ChartLine,
  ChartNoAxesColumn,
  Cloud,
  Code,
  Layers,
  GraduationCap,
  type LucideIcon,
  Presentation,
  Search,
  Sparkles,
  Sprout,
  Sun,
  Zap,
} from 'lucide-react'

import type { FinderQuestion } from '@/modules/catalog/finder'
import type { ProgrammeArt } from '@/modules/catalog/programmes'

/** The icon on each answer card of the programme finder (decoration, always aria-hidden). */
export const OPTION_ICONS: Record<FinderQuestion, Record<string, LucideIcon>> = {
  who: {
    college: GraduationCap,
    graduate: Presentation,
    working: BriefcaseBusiness,
    job_seeking: Search,
  },
  // "I want to…" answers are programmes (D142): they use GOAL_ICONS by illustration.
  goal: {},
  experience: { none: Sprout, some: ChartLine, in_field: Award },
  schedule: { weekday: CalendarDays, weekend: Sun, fast_track: Zap },
}

/** The icon of an "I want to…" answer: its programme's illustration. */
export const GOAL_ICONS: Record<ProgrammeArt, LucideIcon> = {
  code: Code,
  chart: ChartNoAxesColumn,
  network: Sparkles,
  cloud: Cloud,
  general: Layers,
}
