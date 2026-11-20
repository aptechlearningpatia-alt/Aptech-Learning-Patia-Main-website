import {
  Award,
  BriefcaseBusiness,
  CalendarDays,
  ChartLine,
  ChartNoAxesColumn,
  Cloud,
  Code,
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

/** The icon on each answer card of the programme finder (decoration, always aria-hidden). */
export const OPTION_ICONS: Record<FinderQuestion, Record<string, LucideIcon>> = {
  who: {
    college: GraduationCap,
    graduate: Presentation,
    working: BriefcaseBusiness,
    job_seeking: Search,
  },
  goal: { apps: Code, data: ChartNoAxesColumn, ai: Sparkles, cloud: Cloud },
  experience: { none: Sprout, some: ChartLine, in_field: Award },
  schedule: { weekday: CalendarDays, weekend: Sun, fast_track: Zap },
}
