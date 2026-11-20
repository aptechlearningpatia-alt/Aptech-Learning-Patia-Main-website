'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'

/** A learner page that failed to render: a retry, inside the learner frame (its sidebar stays). */
export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useTranslations('errorPage')
  const td = useTranslations('dashboard')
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
            <Link href="/dashboard">{td('back')}</Link>
          </Button>
        </>
      }
    />
  )
}
