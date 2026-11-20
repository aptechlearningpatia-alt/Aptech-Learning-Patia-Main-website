import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { ForgotPasswordForm } from '@/components/forms/auth-forms'
import { AUTH_LINK } from '@/components/site/auth-parts'
import { cn } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('forgot'), robots: { index: false } }
}

/** Ask for a password-reset link (same answer whether or not the account exists). */
export default async function ForgotPasswordPage() {
  const t = await getTranslations('auth.forgot')
  return (
    <>
      <Link href="/login" className={cn('inline-flex items-center gap-1.5 self-start', AUTH_LINK)}>
        <ArrowLeft aria-hidden className="size-3.5" />
        {t('back')}
      </Link>
      <ForgotPasswordForm />
    </>
  )
}
