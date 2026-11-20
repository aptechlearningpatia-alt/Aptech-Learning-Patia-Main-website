import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'

/** Shown when a page asks for something that isn't there (e.g. a draft or removed course). */
export default async function NotFound() {
  const t = await getTranslations('notFound')
  return (
    <DeadEnd
      label={t('label')}
      title={t('title')}
      body={t('body')}
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/programmes">{t('allProgrammes')}</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/">{t('home')}</Link>
          </Button>
        </>
      }
    />
  )
}
