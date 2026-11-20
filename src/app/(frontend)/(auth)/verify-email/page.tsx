import config from '@payload-config'
import { ArrowRight, Check, CircleAlert } from 'lucide-react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { LoginForm } from '@/components/forms/auth-forms'
import { AUTH_LEDE, AUTH_LINK, AuthCard } from '@/components/site/auth-parts'
import { Button } from '@/components/ui/button'
import { getCurrentUser, homeFor, safeNext } from '@/modules/accounts/current-user'
import { redeemAccountToken } from '@/modules/accounts/tokens'
import { NEXT_COOKIE, welcomePath } from '@/modules/accounts/welcome'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('verify'), robots: { index: false } }
}

/**
 * Confirms an email from the link we sent, then offers the log-in form (the
 * link never signs anyone in by itself). Repeat clicks — or a mail scanner
 * opening the link first — are harmless: it keeps working until it expires.
 */
export default async function VerifyEmailPage({ searchParams }: PageProps<'/verify-email'>) {
  const raw = (await searchParams).token
  const token = Array.isArray(raw) ? raw[0] : raw
  const [t, payload, current, jar] = await Promise.all([
    getTranslations('auth.verify'),
    getPayload({ config }),
    getCurrentUser(),
    cookies(),
  ])
  const userId = token ? await redeemAccountToken(payload, 'verify', token) : null
  if (!userId)
    return (
      <AuthCard tone="notice" icon={<CircleAlert />} title={t('invalidTitle')}>
        <p className={AUTH_LEDE}>{t('invalidBody')}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button asChild size="lg" className="px-6 font-bold">
            <Link href="/login">{t('logIn')}</Link>
          </Button>
          <Link href="/register" className={AUTH_LINK}>
            {t('registerAgain')}
          </Link>
        </div>
      </AuthCard>
    )

  const user = await payload.findByID({ collection: 'users', id: userId, overrideAccess: true })
  if (!user.emailVerifiedAt) {
    await payload.update({
      collection: 'users',
      id: userId,
      data: { emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
  }
  if (current)
    return (
      <AuthCard icon={<Check strokeWidth={2.6} />} title={t('successTitle')}>
        <p className={AUTH_LEDE}>{t('signedInBody')}</p>
        <Button asChild size="lg" className="self-start px-6 font-bold">
          <Link href={homeFor(current.role)}>
            {t('continue')}
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </AuthCard>
    )

  // Where the sign-up was heading (same browser): the welcome page goes on there.
  const next = welcomePath(safeNext(jar.get(NEXT_COOKIE)?.value))
  return (
    <>
      <AuthCard icon={<Check strokeWidth={2.6} />} title={t('successTitle')}>
        <p className={AUTH_LEDE}>{t('successBody')}</p>
      </AuthCard>
      <LoginForm next={next} defaultEmail={user.email} googleHref={null} />
    </>
  )
}
