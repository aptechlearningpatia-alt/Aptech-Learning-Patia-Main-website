import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { contactLinks } from '@/components/site/contact-links'
import { Button } from '@/components/ui/button'
import { courseBatchesHref } from '@/modules/catalog/programmes'
import type { Course } from '@/payload-types'

import { ENROL_TITLE, EnrolNav } from './shell'

/** Why steps 2–3 can't go on. */
export type EnrolUnavailableReason = 'upcoming' | 'full' | 'closed' | 'cancelled' | 'staff'

/**
 * Steps 2–3 when the batch can't be joined now, or the account can't enrol:
 * why, and what to do instead (the waitlist, a "get notified" request, or the
 * other batches). Rendered inside the step's EnrolCard.
 */
export async function EnrolUnavailable({
  reason,
  slug,
  code,
  course,
  backHref,
}: {
  reason: EnrolUnavailableReason
  slug: string
  code: string
  course: Pick<Course, 'slug' | 'phases'>
  backHref: string
}) {
  const t = await getTranslations('enrol')
  const action =
    reason === 'upcoming'
      ? { href: contactLinks.notify(slug, code), label: t('unavailable.upcoming.action') }
      : reason === 'full'
        ? { href: contactLinks.waitlist(slug, code), label: t('unavailable.full.action') }
        : reason === 'staff'
          ? null
          : { href: courseBatchesHref(course), label: t(`unavailable.${reason}.action`) }
  return (
    <>
      <h1 id="enrol-title" className={ENROL_TITLE}>
        {t(`unavailable.${reason}.title`)}
      </h1>
      <p className="text-base text-ink-soft">{t(`unavailable.${reason}.body`)}</p>
      {action && (
        <Button asChild size="lg" variant="outline" className="self-start">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
      <EnrolNav back={{ href: backHref, label: t('steps.back') }} />
    </>
  )
}
