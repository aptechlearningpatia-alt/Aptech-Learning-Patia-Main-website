import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { CareerPrepLabel } from '@/components/site/career-prep-label'
import { Crumbs } from '@/components/site/page-hero'
import { TABLE_HEAD, TEACH_CARD, TEACH_PAGE, TeachBand, TeachEmpty } from '@/components/teach/parts'
import { createFormat } from '@/i18n/format'
import { todayIn } from '@/lib/time'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { careerPrepForBatch } from '@/modules/learning/career-prep'
import { CAREER_PREP_ITEMS } from '@/modules/learning/rules'
import { teachingBatch } from '@/modules/learning/teaching'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachCareer'), robots: { index: false } }
}

/** A batch's career preparation for its mentors and staff: every learner's four items at a glance. */
export default async function TeachCareerPage({ params }: PageProps<'/teach/[code]/career'>) {
  const { code } = await params
  const user = await requireUser(`/teach/${code}/career`)
  const payload = await getPayload({ config })
  const space = await teachingBatch(payload, user, code)
  if (!space) notFound()
  const learners = await careerPrepForBatch(payload, user, space.batch)
  if (!learners) notFound()
  const [t, tp, locale] = await Promise.all([
    getTranslations('teach.career'),
    getTranslations('careerPrep'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { batch, course } = space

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
        id="career-title"
        tone={course.tone ?? null}
        label={course.title}
        title={t('title')}
        facts={t('lede')}
      />

      {learners.length === 0 ? (
        <TeachEmpty title={t('noLearners')}>
          <p>{t('noLearnersHint')}</p>
        </TeachEmpty>
      ) : (
        <section aria-label={t('table')} className={TEACH_CARD}>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <caption className="sr-only">{t('table')}</caption>
              <thead className={TABLE_HEAD}>
                <tr>
                  <th scope="col" className="py-2 pr-4">
                    {t('learner')}
                  </th>
                  {CAREER_PREP_ITEMS.map((item) => (
                    <th key={item} scope="col" className="py-2 pr-4">
                      {tp(`items.${item}`)}
                    </th>
                  ))}
                  <th scope="col" className="py-2 pr-4">
                    {t('updated')}
                  </th>
                  <th scope="col" className="py-2">
                    <span className="sr-only">{t('actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {learners.map((l) => (
                  <tr key={l.id} className="border-t border-rule align-top">
                    <th scope="row" className="py-3 pr-4 text-[0.9375rem] font-bold">
                      {l.name}
                    </th>
                    {l.items.map((v) => (
                      <td key={v.item} className={cn('py-3 pr-4', !v.changedAt && 'text-ink-soft')}>
                        <CareerPrepLabel view={v} />
                      </td>
                    ))}
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {l.lastChangedAt
                        ? format.date(
                            todayIn(batch.timezone, new Date(l.lastChangedAt)),
                            'dayMonth',
                          )
                        : t('never')}
                    </td>
                    <td className="py-3">
                      <Link
                        href={`/teach/${code}/career/${l.id}`}
                        className="font-bold whitespace-nowrap underline decoration-2 underline-offset-4"
                      >
                        {t('update', { name: l.name })}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
