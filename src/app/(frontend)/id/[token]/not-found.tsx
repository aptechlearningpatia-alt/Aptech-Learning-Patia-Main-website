import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { DeadEnd } from '@/components/site/dead-end'
import { Button } from '@/components/ui/button'
import { getSiteSettings } from '@/modules/catalog/queries'

/** The check page for a code no student has (mistyped, forged or replaced). */
export default async function IdCheckNotFound() {
  const [t, settings] = await Promise.all([getTranslations('idCheck.notFound'), getSiteSettings()])
  return (
    <DeadEnd
      label={t('label')}
      title={t('title')}
      body={t('body', { brand: settings.instituteName })}
      actions={
        <>
          <Button asChild size="lg">
            <Link href="/">{t('home')}</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/contact">{t('contact')}</Link>
          </Button>
        </>
      }
    />
  )
}
