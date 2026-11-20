import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { contactLinks } from '@/components/site/contact-links'
import { Button } from '@/components/ui/button'

/**
 * The programme page's closing band (#plan, D135): no fees and no online
 * enrolment — "Reserve a seat" (the seat dialog with this course picked;
 * without JavaScript, this page) or "Request a call back". An advisor then
 * calls to choose the level and batch, and staff enrol the learner.
 */
export async function ReserveBand({ href, shortName }: { href: string; shortName: string }) {
  const t = await getTranslations('programme.reserve')
  return (
    <section id="plan" aria-labelledby="plan-title" className="scroll-mt-24 py-24">
      <div className="container-page">
        <div className="on-black reveal flex flex-col items-start gap-6 rounded-[2rem] p-[clamp(1.75rem,5vw,3.5rem)] md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-[38rem] flex-col gap-3">
            <h2 id="plan-title" className="text-h2 leading-[1.1]">
              {t('title', { programme: shortName })}
            </h2>
            <p className="text-lg leading-[1.6] text-ink/80">{t('lede')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={href} data-seat-claim data-seat-course={href}>
                {t('reserve')} <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={contactLinks.advisor()}>{t('call')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
