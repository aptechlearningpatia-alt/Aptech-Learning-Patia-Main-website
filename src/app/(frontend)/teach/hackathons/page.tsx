import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { HackathonGlyph, PhaseChip } from '@/components/site/hackathon-card'
import { Crumbs } from '@/components/site/page-hero'
import {
  TEACH_CARD,
  TEACH_CARD_TITLE,
  TEACH_PAGE,
  TeachBand,
  TeachEmpty,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { homeFor, requireUser } from '@/modules/accounts/current-user'
import { reviewableHackathons } from '@/modules/hackathons/service'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachHackathons'), robots: { index: false } }
}

/** The hackathons this person judges (staff: all of them). */
export default async function TeachHackathonsPage() {
  const user = await requireUser('/teach/hackathons')
  if (!hasRole(user, 'admin', 'staff', 'instructor')) redirect(homeFor(user.role))
  const payload = await getPayload({ config })
  const [events, t, locale] = await Promise.all([
    reviewableHackathons(payload, user),
    getTranslations('teach.hackathons'),
    getLocale(),
  ])
  const format = createFormat(locale)
  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[{ label: t('teaching'), href: '/teach' }, { label: t('title') }]}
      />
      <TeachBand id="judging-title" label={t('label')} title={t('title')} facts={t('lede')} />
      {events.length === 0 ? (
        <TeachEmpty title={t('none')} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-5">
          {events.map(({ event, phase }) => (
            <li key={event.id} className="flex">
              <article className={cn(TEACH_CARD, 'w-full')}>
                <div className="flex items-center justify-between gap-3">
                  <span
                    aria-hidden
                    className="flex size-11 items-center justify-center rounded-[0.875rem] bg-black text-yellow dark:bg-paper-sunken"
                  >
                    <HackathonGlyph className="size-5" />
                  </span>
                  <PhaseChip phase={phase} />
                </div>
                <h2 className={TEACH_CARD_TITLE}>{event.title}</h2>
                <p className="text-sm text-ink-soft">
                  {t('deadline', {
                    when: format.instant(new Date(event.closesAt), event.timezone),
                  })}
                </p>
                <div className="mt-auto pt-1">
                  <Button asChild>
                    <Link href={`/teach/hackathons/${event.slug}`}>
                      {t('openEntries', { title: event.title })}
                    </Link>
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
