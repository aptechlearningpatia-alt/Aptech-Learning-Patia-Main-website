import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { DoneContent } from '@/components/enrol/done'
import { EnrolCard, EnrolLayout } from '@/components/enrol/shell'
import { EnrolSummary } from '@/components/enrol/summary'
import type { Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { requireUser } from '@/modules/accounts/current-user'
import { enrolDonePath } from '@/modules/catalog/programmes'
import { getSiteSettings, listProgrammes } from '@/modules/catalog/queries'
import { enrolDoneView } from '@/modules/payments/enrol-done'

type Props = PageProps<'/checkout/[reference]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('checkoutStatus'), robots: { index: false } }
}

/**
 * Step 4 of enrolling (M25), where the payment page returns and emails link:
 * the enrolment's real state and the one thing to do next. Confirmed only by
 * the payment provider's verified message (or a payment staff record) —
 * until then it says so, with "Check again". Only the learner and staff can
 * see it.
 */
export default async function EnrolDonePage({ params }: Props) {
  const { reference } = await params
  const user = await requireUser(enrolDonePath(reference))
  const [payload, locale, settings, programmes] = await Promise.all([
    getPayload({ config }),
    getLocale(),
    getSiteSettings(),
    listProgrammes(),
  ])
  const view = await enrolDoneView(payload, user, reference, {
    format: createFormat(locale as Locale),
    settings,
  })
  if (!view) notFound()
  const tone =
    view.course.kind === 'programme'
      ? (programmes.find((p) => p.slug === view.course.slug)?.tone ?? null)
      : null

  return (
    <EnrolLayout step={view.step}>
      <EnrolCard tone={tone}>
        <DoneContent view={view} locale={locale as Locale} />
      </EnrolCard>
      <EnrolSummary
        title={view.course.title}
        tone={tone}
        kind={view.course.kind}
        level={view.batch.level ?? view.course.level}
        weeks={view.batch.weeks}
        batch={view.batch}
        money={{
          fee: view.amounts.base,
          discount: view.amounts.discount
            ? { code: view.amounts.discountCode ?? '', amount: view.amounts.discount }
            : null,
          due: { kind: view.paid ? 'paid' : 'toPay', amount: view.paid ?? view.dueNow },
          instalments: view.instalments?.map((part) => part.amount) ?? null,
        }}
        receipt={view.receiptNumber}
      />
    </EnrolLayout>
  )
}
