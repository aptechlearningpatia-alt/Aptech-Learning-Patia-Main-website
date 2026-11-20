import config from '@payload-config'
import { LifeBuoy } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { NewRequestForm } from '@/components/forms/support-forms'
import { PANEL_CLASS, ProfilePanelHead } from '@/components/profile/panel-head'
import { HowHelpWorks, SUPPORT_ASIDE, SUPPORT_MAIN, SUPPORT_ROW } from '@/components/support/parts'
import { SupportFrame } from '@/components/support/support-frame'
import { requireUser } from '@/modules/accounts/current-user'
import { getSiteSettings } from '@/modules/catalog/queries'
import { SUPPORT_CATEGORIES } from '@/modules/support/rules'
import { hasBoard, listEnrolmentChoices } from '@/modules/support/queries'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('supportNew'), robots: { index: false } }
}

/**
 * Ask for help. `?about=mock_interview` fills in the career topic and subject
 * ("Book a mock interview" on the dashboard); `?enrollment=<id>` preselects one
 * of the learner's own enrolments. Anything else is ignored.
 */
export default async function NewSupportRequestPage({ searchParams }: PageProps<'/support/new'>) {
  const params = await searchParams
  const about = params.about === 'mock_interview' ? 'mock_interview' : undefined
  const enrollment =
    typeof params.enrollment === 'string' && /^\d+$/.test(params.enrollment)
      ? params.enrollment
      : undefined
  const query = new URLSearchParams({
    ...(about && { about }),
    ...(enrollment && { enrollment }),
  }).toString()
  const user = await requireUser(`/support/new${query ? `?${query}` : ''}`)
  const payload = await getPayload({ config })
  const [choices, settings, t] = await Promise.all([
    listEnrolmentChoices(payload, user),
    getSiteSettings(),
    getTranslations('support'),
  ])
  const initial = {
    ...(about && { category: 'career', subject: t('prefill.mockInterview') }),
    // Only the learner's own enrolments are listed (read with access control on).
    ...(enrollment && choices.some((c) => c.value === enrollment) && { enrollment }),
  }

  return (
    <SupportFrame
      student={user.role === 'student'}
      bell={hasBoard(choices)}
      title={t('newTitle')}
      crumbs={[{ label: t('title'), href: '/support' }, { label: t('newTitle') }]}
    >
      <p className="max-w-[45rem] text-base leading-[1.55] text-ink-soft">{t('newLede')}</p>
      <div className={SUPPORT_ROW}>
        <div className={SUPPORT_MAIN}>
          <section aria-labelledby="request-form-title" className={PANEL_CLASS}>
            <ProfilePanelHead
              icon={LifeBuoy}
              titleId="request-form-title"
              title={t('formTitle')}
              description={t('formDescription')}
            />
            <NewRequestForm
              categories={SUPPORT_CATEGORIES.map((value) => ({
                value,
                label: t(`categories.${value}`),
              }))}
              enrollments={choices.map(({ value, label }) => ({ value, label }))}
              initial={initial}
            />
          </section>
        </div>
        <aside aria-label={t('asideLabel')} className={SUPPORT_ASIDE}>
          <HowHelpWorks whatsappNumber={settings.whatsappNumber} />
        </aside>
      </div>
    </SupportFrame>
  )
}
