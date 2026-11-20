import { getTranslations } from 'next-intl/server'

import type { Format } from '@/i18n/format'
import { addDays, todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { AnnouncementView } from '@/modules/learning/board'

import { CARD_CLASS, CardFooter, CardLink, ROWS_CLASS } from './card'

const ITEM = 'flex flex-col gap-1 rounded-[1rem] bg-yellow-pale p-3.5'

/**
 * "Announcements" (yellow in both themes, black focus rings): on the dashboard
 * the headlines of the two newest batch announcements (as the board); on the enrolment page every
 * announcement in full.
 */
export async function AnnouncementsCard({
  announcements,
  reference,
  variant,
  zone,
  now,
  format,
}: {
  announcements: AnnouncementView[]
  reference: string | null
  variant: 'board' | 'space'
  zone: string
  now: Date
  format: Format
}) {
  const t = await getTranslations('dashboard')
  const shown = variant === 'board' ? announcements.slice(0, 2) : announcements
  const today = todayIn(zone, now)
  const when = (publishedAt: string | null) => {
    if (!publishedAt) return null
    const day = todayIn(zone, new Date(publishedAt))
    if (day === today) return t('announcements.today')
    if (day === addDays(today, -1)) return t('announcements.yesterday')
    return format.date(day, 'weekdayDayMonth')
  }
  return (
    <section
      id="announcements"
      aria-labelledby="announcements-title"
      className={cn(CARD_CLASS, 'border-yellow bg-yellow text-black [--focus:var(--black)]')}
    >
      <h2 id="announcements-title" className="text-h3">
        {t('announcements.title')}
      </h2>
      {shown.length === 0 ? (
        <p className="text-sm">{t('announcements.empty')}</p>
      ) : (
        <ul className={ROWS_CLASS}>
          {shown.map((a) => {
            const label = when(a.publishedAt)
            return (
              <li key={a.id} className={ITEM}>
                {label && <p className="font-mono text-xs">{label}</p>}
                <h3 className="font-sans text-[0.9375rem] leading-[1.45] font-semibold tracking-normal">
                  {a.title}
                </h3>
                {/* The board shows the headline only; the whole text is on the enrolment page. */}
                {variant === 'space' && (
                  <p className="text-[0.8125rem] leading-[1.45] whitespace-pre-line">{a.body}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {variant === 'board' && reference && announcements.length > 0 && (
        <CardFooter>
          <CardLink href={`/dashboard/${reference}#announcements`}>
            {t('announcements.all', { count: announcements.length })}
          </CardLink>
        </CardFooter>
      )}
    </section>
  )
}
