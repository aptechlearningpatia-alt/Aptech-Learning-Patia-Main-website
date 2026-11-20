import config from '@payload-config'
import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { FormNotice } from '@/components/forms/fields'
import { LearnerHeader } from '@/components/learner/learner-header'
import { LearnerShell } from '@/components/learner/learner-shell'
import { CareerGoalSection } from '@/components/profile/career-goal'
import {
  type DetailField,
  type DetailItem,
  DetailsSection,
} from '@/components/profile/details-section'
import { EnrolmentSection } from '@/components/profile/enrolments'
import { IdCardPanel } from '@/components/profile/id-card'
import { NotificationsSection } from '@/components/profile/notifications'
import { ID_COLUMN } from '@/components/profile/panel-head'
import { ProfileIntro } from '@/components/profile/profile-intro'
import { SecuritySection } from '@/components/profile/security'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE, timeZoneChoices, todayIn } from '@/lib/time'
import { getCurrentUser, requireUser } from '@/modules/accounts/current-user'
import { getIdCard } from '@/modules/accounts/id-card'
import { toProfileView } from '@/modules/accounts/profile'
import {
  careerRoleOptions,
  FIELD_LIMITS,
  PROFILE_PATH,
  type ProfileSection,
} from '@/modules/accounts/profile-rules'
import { getSiteSettings, listProgrammes } from '@/modules/catalog/queries'
import { listMyEnrolments } from '@/modules/learning/queries'
import { instalmentPlansFor } from '@/modules/payments/instalments'

export async function generateMetadata(): Promise<Metadata> {
  const [t, user] = await Promise.all([getTranslations('meta'), getCurrentUser()])
  return { title: user?.role === 'student' ? t('profile') : t('account'), robots: { index: false } }
}

/** Forms that can start open from the address (`?edit=`; the no-JavaScript Edit links). */
const EDITABLE = ['personal', 'education', 'contact', 'password'] as const
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * The profile (M28, "Profile & student ID" board; D86). Students see every
 * section inside the learner frame; staff, instructors and admins get their
 * name, contact and security in the site's frame.
 */
export default async function AccountPage({ searchParams }: PageProps<'/account'>) {
  const user = await requireUser(PROFILE_PATH)
  const payload = await getPayload({ config })
  const [params, locale, t, tf] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations('profile'),
    getTranslations('profile.fields'),
  ])
  const student = user.role === 'student'
  const [records, programmes, card, settings] = student
    ? await Promise.all([
        listMyEnrolments(payload, user),
        listProgrammes(),
        getIdCard(payload, user, locale),
        getSiteSettings(),
      ])
    : [[], [], null, null]
  // Instalment plans of the learner's enrolments (M26): the board's progress, Pay pill and parts.
  const plans = await instalmentPlansFor(
    payload,
    user,
    records.map((r) => r.id),
  )
  const view = toProfileView(user)
  const edit = EDITABLE.find((s) => s === first(params.edit)) ?? null
  const zone = user.timezone || DEFAULT_TIMEZONE
  const format = createFormat(locale)

  // Personal details, Education & experience, Contact: what the view shows and what the form asks.
  const sections: Record<
    ProfileSection,
    {
      title: string
      description: string
      editLabel: string
      items: DetailItem[]
      fields: DetailField[]
    }
  > = {
    personal: {
      title: t('personal.title'),
      description: t('personal.description'),
      editLabel: t('personal.edit'),
      items: [
        { name: 'name', label: tf('name'), value: view.name },
        {
          name: 'preferredName',
          label: tf('preferredName'),
          value: view.preferredName,
          addable: true,
        },
        { name: 'languages', label: tf('languages'), value: view.languages, addable: true },
        // Country and timezone share one entry, so the view keeps the board's two rows.
        {
          name: 'country',
          label: tf('place'),
          value: [view.country, view.timezone.replace(/_/g, ' ')].filter(Boolean).join(' · '),
          addable: true,
        },
      ],
      fields: [
        {
          kind: 'text',
          name: 'name',
          label: tf('name'),
          value: view.name,
          required: true,
          autoComplete: 'name',
          maxLength: FIELD_LIMITS.name,
        },
        {
          kind: 'text',
          name: 'preferredName',
          label: tf('preferredName'),
          value: view.preferredName,
          autoComplete: 'nickname',
          maxLength: FIELD_LIMITS.preferredName,
        },
        {
          kind: 'text',
          name: 'languages',
          label: tf('languages'),
          value: view.languages,
          autoComplete: 'off',
          maxLength: FIELD_LIMITS.languages,
          placeholder: tf('languagesPlaceholder'),
        },
        {
          kind: 'text',
          name: 'country',
          label: tf('country'),
          value: view.country,
          autoComplete: 'country-name',
          maxLength: FIELD_LIMITS.country,
        },
        {
          kind: 'select',
          name: 'timezone',
          label: tf('timezone'),
          value: view.timezone,
          hint: tf('timezoneHint'),
          emptyLabel: view.timezone ? undefined : tf('timezoneNotSet'),
          options: timeZoneChoices(view.timezone).map((z) => ({
            value: z,
            label: z.replace(/_/g, ' '),
          })),
        },
      ],
    },
    education: {
      title: t('education.title'),
      description: t('education.description'),
      editLabel: t('education.edit'),
      items: [
        {
          name: 'qualification',
          label: tf('qualification'),
          value: view.background.qualification,
          addable: true,
        },
        {
          name: 'passingYear',
          label: tf('passingYear'),
          value: view.background.passingYear,
          addable: true,
        },
        {
          name: 'currentWork',
          label: tf('currentWork'),
          value: view.background.currentWork,
          addable: true,
        },
        { name: 'skills', label: tf('skills'), value: view.background.skills, addable: true },
      ],
      fields: [
        {
          kind: 'text',
          name: 'qualification',
          label: tf('qualification'),
          value: view.background.qualification,
          autoComplete: 'off',
          maxLength: FIELD_LIMITS.qualification,
          placeholder: tf('qualificationPlaceholder'),
        },
        {
          kind: 'text',
          name: 'passingYear',
          label: tf('passingYear'),
          value: view.background.passingYear,
          inputMode: 'numeric',
          autoComplete: 'off',
          maxLength: 4,
          placeholder: tf('passingYearPlaceholder'),
        },
        {
          kind: 'text',
          name: 'currentWork',
          label: tf('currentWork'),
          value: view.background.currentWork,
          autoComplete: 'organization-title',
          maxLength: FIELD_LIMITS.currentWork,
          placeholder: tf('currentWorkPlaceholder'),
        },
        {
          kind: 'textarea',
          name: 'skills',
          label: tf('skills'),
          value: view.background.skills,
          maxLength: FIELD_LIMITS.skills,
        },
      ],
    },
    contact: {
      title: t('contact.title'),
      description: t('contact.description'),
      editLabel: t('contact.edit'),
      items: [
        { name: 'email', label: tf('email'), value: view.email, verified: view.emailVerified },
        { name: 'phone', label: tf('phone'), value: view.phone, addable: true },
        {
          name: 'linkedinUrl',
          label: tf('linkedinUrl'),
          value: view.linkedinUrl,
          href: view.linkedinUrl || undefined,
          addable: true,
        },
        { name: 'bestTime', label: tf('bestTime'), value: view.bestTime, addable: true },
      ],
      fields: [
        { kind: 'email', label: tf('email'), value: view.email, verified: view.emailVerified },
        {
          kind: 'text',
          name: 'phone',
          label: tf('phone'),
          value: view.phone,
          type: 'tel',
          autoComplete: 'tel',
          maxLength: FIELD_LIMITS.phone,
          hint: tf('phoneHint'),
        },
        {
          kind: 'text',
          name: 'linkedinUrl',
          label: tf('linkedinUrl'),
          value: view.linkedinUrl,
          type: 'url',
          autoComplete: 'url',
          maxLength: FIELD_LIMITS.linkedinUrl,
          placeholder: tf('linkedinPlaceholder'),
        },
        {
          kind: 'text',
          name: 'bestTime',
          label: tf('bestTime'),
          value: view.bestTime,
          autoComplete: 'off',
          maxLength: FIELD_LIMITS.bestTime,
          placeholder: tf('bestTimePlaceholder'),
        },
      ],
    },
  }
  const details = (section: ProfileSection) => (
    <DetailsSection
      key={section}
      section={section}
      startEditing={edit === section}
      {...sections[section]}
    />
  )

  const { security: sec } = view
  const security = (
    <SecuritySection
      password={{
        mode: sec.passwordSetAt || !sec.googleLinked ? 'change' : 'set',
        line: sec.passwordSetAt
          ? t('security.passwordChanged', {
              date: format.startDay(todayIn(zone, new Date(sec.passwordSetAt))),
            })
          : sec.googleLinked
            ? t('security.passwordNone')
            : t('security.passwordOriginal'),
      }}
      google={{ available: sec.googleAvailable, linked: sec.googleLinked }}
      sessions={sec.sessions.map((s) => {
        const when = format.instant(new Date(s.createdAt), zone)
        return {
          id: s.id,
          current: s.current,
          title: t('security.signedInAt', { when }),
          until: t('security.until', {
            date: format.startDay(todayIn(zone, new Date(s.expiresAt))),
          }),
          signOutLabel: t('security.signOutOne', { when }),
        }
      })}
      startChanging={edit === 'password'}
      passwordChanged={first(params.password) === 'changed'}
    />
  )
  const resetNotice = first(params.reset) === '1' && <FormNotice message={t('resetDone')} />
  const jump = (
    key:
      | 'idCard'
      | 'personal'
      | 'education'
      | 'contact'
      | 'goal'
      | 'enrolment'
      | 'notifications'
      | 'security',
    href: string,
  ) => ({ href, label: t(`jump.${key}`) })

  if (!student)
    return (
      <div className="container-page max-w-3xl py-12">
        <header className="mb-8 flex flex-col gap-3">
          <p className="annot text-ink-soft">{t('eyebrow')}</p>
          <h1 className="text-h2 leading-[1.15]">{t('titleOther')}</h1>
        </header>
        <div className="flex flex-col gap-5">
          {resetNotice}
          <ProfileIntro
            lede={t('ledeOther')}
            label={t('jump.label')}
            links={[
              jump('personal', '#personal'),
              jump('contact', '#contact'),
              jump('security', '#security'),
            ]}
          />
          {details('personal')}
          {details('contact')}
          {security}
        </div>
      </div>
    )

  const active = records.filter((r) => r.status !== 'cancelled' && r.status !== 'withdrawn')
  const roleOptions = careerRoleOptions(
    programmes,
    active.map((r) => r.course.id),
    view.careerGoal.roles,
  )
  const hasMentor = records.some((r) => r.status === 'confirmed' || r.status === 'completed')
  const jumpLinks = [
    ...(card ? [jump('idCard', '#id-card')] : []),
    jump('personal', '#personal'),
    jump('education', '#education'),
    jump('contact', '#contact'),
    jump('goal', '#goal'),
    jump('enrolment', '#enrolment'),
    jump('notifications', '#notifications'),
    jump('security', '#security'),
  ]

  return (
    <LearnerShell>
      <LearnerHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        chipCurrent
        bellHref={hasMentor ? undefined : null}
      />
      <div className="flex flex-col gap-[1.375rem]">
        {resetNotice}
        <ProfileIntro lede={t('lede')} label={t('jump.label')} links={jumpLinks} />
        <div className="flex flex-wrap items-start gap-7">
          {card && settings && (
            <IdCardPanel card={card} brand={settings.instituteName} className={ID_COLUMN} />
          )}
          <div className="flex min-w-0 flex-[2_1_35rem] flex-col gap-5">
            {details('personal')}
            {details('education')}
            {details('contact')}
            <CareerGoalSection
              aim={view.careerGoal.aim}
              roles={view.careerGoal.roles}
              options={roleOptions}
              programmeInterest={view.careerGoal.programmeInterest}
              programmes={programmes.map((p) => ({ id: p.id, title: p.title }))}
              notes={view.careerGoal.notes}
              hasMentor={hasMentor}
            />
            <EnrolmentSection records={records} plans={plans} programmes={programmes} zone={zone} />
            <NotificationsSection prefs={view.notifications} />
            {security}
          </div>
        </div>
      </div>
    </LearnerShell>
  )
}
