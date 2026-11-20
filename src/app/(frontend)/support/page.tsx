import config from '@payload-config'
import { MessagesSquare } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { PANEL_CLASS, ProfilePanelHead } from '@/components/profile/panel-head'
import {
  HowHelpWorks,
  StatusChip,
  SUPPORT_ASIDE,
  SUPPORT_MAIN,
  SUPPORT_ROW,
} from '@/components/support/parts'
import { SupportFrame } from '@/components/support/support-frame'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { requireUser } from '@/modules/accounts/current-user'
import { getSiteSettings } from '@/modules/catalog/queries'
import { hasBoard, listEnrolmentChoices, listMyRequests } from '@/modules/support/queries'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('support'), robots: { index: false } }
}

/**
 * Help & support (M33 part 2): the learner's help requests, newest activity
 * first, in the learner frame for students; staff answer in the admin.
 */
export default async function SupportPage() {
  const user = await requireUser('/support')
  if (hasRole(user, 'admin', 'staff')) redirect('/admin/collections/support-requests')
  const payload = await getPayload({ config })
  const [requests, choices, settings, t, locale] = await Promise.all([
    listMyRequests(payload, user),
    listEnrolmentChoices(payload, user),
    getSiteSettings(),
    getTranslations('support'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const zone = user.timezone || DEFAULT_TIMEZONE
  const ask = (
    <Button asChild size="lg" className="self-start">
      <Link href="/support/new">{t('new')}</Link>
    </Button>
  )

  return (
    <SupportFrame
      student={user.role === 'student'}
      bell={hasBoard(choices)}
      eyebrow={t('eyebrow')}
      title={t('title')}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[45rem] text-base leading-[1.55] text-ink-soft">{t('lede')}</p>
        {requests.length > 0 && ask}
      </div>
      <div className={SUPPORT_ROW}>
        <div className={SUPPORT_MAIN}>
          <section id="requests" aria-labelledby="requests-title" className={PANEL_CLASS}>
            <ProfilePanelHead
              icon={MessagesSquare}
              titleId="requests-title"
              title={t('listTitle')}
              description={
                requests.length ? t('listDescription', { count: requests.length }) : t('empty')
              }
            />
            {requests.length === 0 ? (
              <div className="flex flex-col items-start gap-4 rounded-[1.125rem] bg-paper p-5">
                <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{t('emptyBody')}</p>
                {ask}
              </div>
            ) : (
              <ul className="flex flex-col">
                {requests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center gap-3 border-t border-rule py-3.5 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Link
                        href={`/support/${r.reference}`}
                        className="text-[0.9375rem] leading-[1.3] font-semibold break-words underline-offset-4 hover:underline"
                      >
                        {r.subject}
                      </Link>
                      <p className="text-[0.8125rem] text-ink-soft">
                        {t('rowLine', {
                          reference: r.reference ?? '',
                          topic: t(`categories.${r.category}`),
                          date: format.date(
                            todayIn(zone, new Date(r.lastMessageAt ?? r.updatedAt)),
                          ),
                        })}
                      </p>
                    </div>
                    <StatusChip status={r.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <aside aria-label={t('asideLabel')} className={SUPPORT_ASIDE}>
          <HowHelpWorks whatsappNumber={settings.whatsappNumber} />
        </aside>
      </div>
    </SupportFrame>
  )
}
