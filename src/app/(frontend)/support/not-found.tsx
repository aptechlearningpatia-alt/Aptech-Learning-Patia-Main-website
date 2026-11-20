import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { LearnerHeader } from '@/components/learner/learner-header'
import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'
import { getCurrentUser } from '@/modules/accounts/current-user'

/** A help request that isn't theirs or doesn't exist: the 404, inside the learner frame for students. */
export default async function SupportNotFound() {
  const [tn, t, user] = await Promise.all([
    getTranslations('notFound'),
    getTranslations('support'),
    getCurrentUser(),
  ])
  return (
    <>
      {user?.role === 'student' && <LearnerHeader />}
      <DeadEnd
        label={tn('label')}
        title={tn('title')}
        body={tn('bodyShort')}
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/support">{t('backToList')}</Link>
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
