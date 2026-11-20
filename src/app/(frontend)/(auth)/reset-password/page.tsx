import config from '@payload-config'
import { CircleAlert } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { ResetPasswordForm } from '@/components/forms/auth-forms'
import { AUTH_LEDE, AUTH_TITLE, AuthCard } from '@/components/site/auth-parts'
import { Button } from '@/components/ui/button'
import { redeemAccountToken } from '@/modules/accounts/tokens'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('reset'), robots: { index: false } }
}

/** Choose a new password from the emailed link; a spent or expired link says so straight away. */
export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  const raw = (await searchParams).token
  const token = (Array.isArray(raw) ? raw[0] : raw) ?? ''
  const [t, payload] = await Promise.all([getTranslations('auth.reset'), getPayload({ config })])
  // Only reads: the link is spent when the new password is saved.
  const valid = token ? (await redeemAccountToken(payload, 'reset', token)) !== null : false
  if (!valid)
    return (
      <AuthCard tone="notice" icon={<CircleAlert />} title={t('invalidTitle')}>
        <p className={AUTH_LEDE}>{t('invalidBody')}</p>
        <Button asChild size="lg" className="self-start px-6 font-bold">
          <Link href="/forgot-password">{t('again')}</Link>
        </Button>
      </AuthCard>
    )
  return (
    <div className="flex flex-col gap-[1.125rem]">
      <h1 className={AUTH_TITLE}>{t('title')}</h1>
      <p className={AUTH_LEDE}>{t('lede')}</p>
      <ResetPasswordForm token={token} />
    </div>
  )
}
