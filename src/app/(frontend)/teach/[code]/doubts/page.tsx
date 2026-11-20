import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

import { Chip } from '@/components/blueprint/chip'
import { DoubtAnswerForm } from '@/components/forms/doubt-forms'
import { FormNotice } from '@/components/forms/fields'
import { Crumbs } from '@/components/site/page-hero'
import { ROW, TEACH_PAGE, TeachBand, TeachCard } from '@/components/teach/parts'
import { createFormat, type Format } from '@/i18n/format'
import { requireUser } from '@/modules/accounts/current-user'
import { batchDoubts, type TeachDoubt } from '@/modules/learning/doubts'
import { teachDoubtsPath, videoClock } from '@/modules/learning/rules'

type Props = PageProps<'/teach/[code]/doubts'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachDoubts'), robots: { index: false } }
}

/**
 * A batch's doubts for its mentors and staff (D96): those waiting for an
 * answer first (oldest first), each with the answer form and the "share with
 * the programme" choice, then the answered ones, whose answers can be edited.
 */
export default async function TeachDoubtsPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams])
  const sent = Number(query.sent) || null
  const user = await requireUser(teachDoubtsPath(code))
  const payload = await getPayload({ config })
  const found = await batchDoubts(payload, user, code)
  if (!found) notFound()
  const [t, locale] = await Promise.all([getTranslations('teach.doubts'), getLocale()])
  const format = createFormat(locale)
  const { batch, course, open, answered } = found
  const programme = course.shortName || course.title

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: batch.code, href: `/teach/${code}` },
          { label: t('title') },
        ]}
      />
      <TeachBand
        id="doubts-title"
        tone={course.tone ?? null}
        label={t('label', { code: batch.code })}
        title={t('title')}
        facts={t('facts', { count: open.length })}
      />

      <TeachCard id="doubts-waiting" title={t('waitingTitle')}>
        {open.length === 0 ? (
          <p className="text-ink-soft">{t('emptyWaiting')}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {open.map((d) => (
              <DoubtRow key={d.id} doubt={d} format={format} zone={batch.timezone}>
                <DoubtAnswerForm doubtId={d.id} code={batch.code} programme={programme} />
              </DoubtRow>
            ))}
          </ol>
        )}
      </TeachCard>

      <TeachCard id="doubts-answered" title={t('answeredTitle')}>
        {answered.length === 0 ? (
          <p className="text-ink-soft">{t('emptyAnswered')}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {answered.map((d) => (
              <DoubtRow key={d.id} doubt={d} format={format} zone={batch.timezone}>
                {sent === d.id && <FormNotice message={t('sent')} />}
                <div className="flex flex-col gap-2 rounded-lg border border-rule bg-paper-raised p-4">
                  <p className="leading-[1.6] whitespace-pre-line">{d.answer}</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                    {d.answeredBy &&
                      d.answeredAt &&
                      t('answeredBy', {
                        name: d.answeredBy,
                        when: format.instant(new Date(d.answeredAt), batch.timezone),
                      })}
                    <Chip tone="outline">{d.public ? t('sharedChip') : t('privateChip')}</Chip>
                  </p>
                </div>
                <details className="border-t border-rule">
                  <summary className="cursor-pointer py-3 text-sm font-semibold underline underline-offset-4">
                    {t('edit')}
                  </summary>
                  <div className="pt-3">
                    <DoubtAnswerForm
                      doubtId={d.id}
                      code={batch.code}
                      programme={programme}
                      answer={d.answer}
                      shared={d.public}
                    />
                  </div>
                </details>
              </DoubtRow>
            ))}
          </ol>
        )}
      </TeachCard>
    </div>
  )
}

/** One doubt: who asked about which lesson and when, the moment in the video, the question. */
async function DoubtRow({
  doubt,
  format,
  zone,
  children,
}: {
  doubt: TeachDoubt
  format: Format
  zone: string
  children: ReactNode
}) {
  const t = await getTranslations('teach.doubts')
  return (
    <li id={`doubt-${doubt.id}`} className={`${ROW} flex scroll-mt-24 flex-col gap-3`}>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-ink-soft">
          {t('asked', {
            name: doubt.learner,
            when: format.instant(new Date(doubt.askedAt), zone),
          })}
          {doubt.atSeconds !== null && <> · {t('at', { time: videoClock(doubt.atSeconds) })}</>}
        </p>
        <Link
          href={doubt.lesson.href}
          className="self-start text-sm font-bold underline underline-offset-4"
        >
          {t('lesson', { title: doubt.lesson.title })}
        </Link>
      </div>
      <p className="text-[1.0625rem] leading-[1.6] font-semibold whitespace-pre-line">
        {doubt.question}
      </p>
      {children}
    </li>
  )
}
