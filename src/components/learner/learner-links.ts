import { PROFILE_PATH } from '@/modules/accounts/profile-rules'

/** The help desk (restyled in M33). */
export const HELP_PATH = '/support'

/** The learner nav (board sidebar + Help & support). `section` items are anchors on /dashboard. */
export const LEARNER_LINKS = [
  { key: 'home', href: '/dashboard' },
  { key: 'roadmap', section: 'roadmap' },
  { key: 'sessions', section: 'sessions' },
  { key: 'projects', section: 'projects' },
  { key: 'careerPrep', section: 'career-prep' },
  { key: 'resources', section: 'resources' },
  { key: 'profile', href: PROFILE_PATH },
  { key: 'help', href: HELP_PATH },
] as const satisfies readonly ({ key: string; href: string } | { key: string; section: string })[]

/** A learner nav item's key (its label is `learner.nav.<key>`). */
export type LearnerLinkKey = (typeof LEARNER_LINKS)[number]['key']

/** A dashboard section: a same-page anchor on /dashboard (keeps ?enrolment=), else /dashboard#section. */
export const sectionHref = (pathname: string, section: string) =>
  pathname === '/dashboard' ? `#${section}` : `/dashboard#${section}`

/** Pages that belong to a dashboard section, which the nav marks instead of Home (NX-Lesson board: lessons → My roadmap). */
const SECTION_PAGES: Record<string, string> = { roadmap: '/dashboard/lessons/' }

/** The dashboard section a page belongs to (e.g. a lesson → "roadmap"), or null. */
export const sectionOfPage = (pathname: string): string | null =>
  Object.entries(SECTION_PAGES).find(([, prefix]) => pathname.startsWith(prefix))?.[0] ?? null

/** `page` on the page itself, `true` on pages below it. */
export function currentness(pathname: string, href: string): 'page' | 'true' | undefined {
  return pathname === href ? 'page' : pathname.startsWith(`${href}/`) ? 'true' : undefined
}

/** A sidebar item (board: 46px tall, 14px radius, 15px, active yellow). */
export const NAV_ITEM_CLASS =
  'flex min-h-[2.875rem] w-full items-center gap-3 rounded-md px-3.5 text-left text-[0.9375rem] font-medium text-ink/90 transition-colors duration-150 hover:bg-ink/10 hover:text-ink [&[aria-current]]:bg-yellow [&[aria-current]]:font-bold [&[aria-current]]:text-black [&[aria-current]:hover]:bg-yellow-hover'
