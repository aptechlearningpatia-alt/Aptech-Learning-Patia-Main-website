import { ArrowRight, Check } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { AUTH_LEDE, AUTH_LINK, AuthCard } from '@/components/site/auth-parts'
import { StudentIdPanel } from '@/components/site/student-id-panel'
import { Button } from '@/components/ui/button'
import { homeFor, requireUser, safeNext } from '@/modules/accounts/current-user'
import { firstName, welcomePath } from '@/modules/accounts/welcome'
import { getSiteSettings } from '@/modules/catalog/queries'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('welcome'), robots: { index: false } }
}

/** Where "Continue" shouldn't point: the dashboard (it has its own link) and this page. */
const NOT_ONWARD = new Set(['/dashboard', '/welcome'])

/**
 * The welcome after the first log in or Google sign-up (Auth board): the
 * student's own ID and the way on. Signed-in students only.
 */
export default async function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
  const raw = (await searchParams).next
  const next = safeNext(Array.isArray(raw) ? raw[0] : raw)
  const user = await requireUser(welcomePath(next))
  if (user.role !== 'student') redirect(homeFor(user.role))
  const [t, settings] = await Promise.all([getTranslations('auth.welcome'), getSiteSettings()])
  const name = firstName(user.name)
  const onward = next && !NOT_ONWARD.has(new URL(next, 'http://x').pathname) ? next : null
  const brand = settings.instituteName
  return (
    <AuthCard
      icon={<Check strokeWidth={2.6} />}
      title={name ? t('title', { brand, name }) : t('titleNoName', { brand })}
    >
      <p className={AUTH_LEDE}>{t('ready')}</p>
      {user.studentId && <StudentIdPanel studentId={user.studentId} note={t('idNote')} />}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button asChild size="lg" className="px-6 font-bold">
          <Link href={onward ?? '/dashboard'}>
            {onward ? t('continue') : t('dashboard')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
        {onward && (
          <Link href="/dashboard" className={AUTH_LINK}>
            {t('dashboard')}
          </Link>
        )}
      </div>
    </AuthCard>
  )
}
