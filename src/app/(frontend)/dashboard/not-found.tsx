import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { LearnerHeader } from '@/components/learner/learner-header'
import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'

/** A learner address that isn't theirs or doesn't exist: the 404, inside the learner frame. */
export default async function DashboardNotFound() {
  const [tn, t] = await Promise.all([getTranslations('notFound'), getTranslations('dashboard')])
  return (
    <>
      <LearnerHeader />
      <DeadEnd
        label={tn('label')}
        title={tn('title')}
        body={tn('bodyShort')}
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/dashboard">{t('back')}</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/">{tn('home')}</Link>
            </Button>
          </>
        }
      />
    </>
  )
}
