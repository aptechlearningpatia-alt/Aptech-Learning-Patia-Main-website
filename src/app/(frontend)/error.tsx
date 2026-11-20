'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'

/** Shown when a page fails to render. Offers a retry instead of a dead end. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useTranslations('errorPage')
  return (
    <DeadEnd
      label={t('label')}
      title={t('title')}
      body={t('body')}
      actions={
        <>
          <Button size="lg" onClick={reset}>
            {t('retry')}
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">{t('home')}</Link>
          </Button>
        </>
      }
    />
  )
}
