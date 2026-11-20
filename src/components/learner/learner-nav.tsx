'use client'

import { LifeBuoy } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'

import {
  currentness,
  LEARNER_LINKS,
  type LearnerLinkKey,
  NAV_ITEM_CLASS,
  sectionHref,
  sectionOfPage,
} from './learner-links'

/** The board's sidebar icons (24px grid, 2px strokes); Help & support isn't on the board. */
const PATHS: Record<Exclude<LearnerLinkKey, 'help'>, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  roadmap: 'M4 19c4 0 4-14 8-14s4 14 8 14',
  sessions: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  projects: 'M8 8l-4 4 4 4M16 8l4 4-4 4',
  careerPrep: 'M4 8h16v11H4zM9 8V5h6v3',
  resources: 'M5 4h10l4 4v12H5zM14 4v5h5',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
}

function NavIcon({ name }: { name: LearnerLinkKey }) {
  if (name === 'help') return <LifeBuoy aria-hidden className="size-[1.125rem] shrink-0" />
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.125rem] shrink-0"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}

/**
 * The learner's own nav ("Student area"): Home, the dashboard's sections (only
 * when the learner has a board — a confirmed or completed enrolment), the
 * profile and help. Pages are marked current; a section only on the pages that
 * belong to it (lessons → My roadmap), and then Home isn't.
 */
export function LearnerNav({ sections }: { sections: boolean }) {
  const t = useTranslations('learner')
  const pathname = usePathname()
  const claimed = sections ? sectionOfPage(pathname) : null
  return (
    <nav aria-label={t('navLabel')}>
      <ul className="flex flex-col gap-1.5">
        {LEARNER_LINKS.filter((link) => sections || !('section' in link)).map((link) => {
          return (
            <li key={link.key}>
              <Link
                href={'section' in link ? sectionHref(pathname, link.section) : link.href}
                aria-current={
                  'section' in link
                    ? link.section === claimed
                      ? 'true'
                      : undefined
                    : claimed && link.key === 'home'
                      ? undefined
                      : currentness(pathname, link.href)
                }
                className={NAV_ITEM_CLASS}
              >
                <NavIcon name={link.key} />
                {t(`nav.${link.key}`)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
