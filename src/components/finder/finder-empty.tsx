import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { contactLinks } from '@/components/site/contact-links'
import { Button } from '@/components/ui/button'

/** The finder before any programme is published: say so and offer an advisor instead of the quiz. */
export async function FinderEmpty() {
  const t = await getTranslations('finder.empty')
  return (
    <div className="flex flex-col items-start gap-4 rounded-3xl border border-rule bg-paper-raised p-[clamp(1.5rem,3.5vw,2.75rem)]">
      <h2 className="text-h2 leading-[1.15]">{t('title')}</h2>
      <p className="text-lede text-ink-soft">{t('body')}</p>
      <Button asChild variant="accent" size="lg">
        <Link href={contactLinks.advisor()}>{t('advisor')}</Link>
      </Button>
    </div>
  )
}
