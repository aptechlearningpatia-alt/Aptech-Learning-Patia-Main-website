import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { CorrectionForm } from '@/components/forms/practice-forms'
import { ClassProgress } from '@/components/site/class-progress'
import { Crumbs } from '@/components/site/page-hero'
import {
  ROW,
  TABLE_HEAD,
  TEACH_PAGE,
  TeachBand,
  TeachCard,
  TeachEmpty,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { batchPractice } from '@/modules/learning/practice'
import { teachingBatch } from '@/modules/learning/teaching'

type Props = PageProps<'/teach/[code]/practice'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachPractice'), robots: { index: false } }
}

/** A batch's practice for its instructors and staff: work to review, progress by learner, units. */
export default async function TeachPracticePage({ params }: Props) {
  const { code } = await params
  const user = await requireUser(`/teach/${code}/practice`)
  const payload = await getPayload({ config })
  const space = await teachingBatch(payload, user, code)
  if (!space) notFound()
  const practice = await batchPractice(payload, user, space.batch)
  if (!practice) notFound()
  const [t, locale] = await Promise.all([getTranslations('teach.practice'), getLocale()])
  const format = createFormat(locale)
  const { batch, course } = space
  const zone = batch.timezone
  const unitName = (n: number, title: string) => t('unitName', { n, title })
  const correcting = hasRole(user, 'admin', 'staff') && practice.learners.length > 0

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
        id="practice-title"
        tone={course.tone ?? null}
        label={course.title}
        title={t('title')}
        facts={t('lede')}
      />

      {practice.units.length === 0 ? (
        <TeachEmpty title={t('noUnits')}>
          <p>{t('noUnitsHint')}</p>
        </TeachEmpty>
      ) : (
        <>
          <TeachCard id="waiting" title={t('waiting', { count: practice.waiting.length })}>
            {practice.waiting.length === 0 ? (
              <p className="text-ink-soft">{t('nothingWaiting')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {practice.waiting.map((w) => (
                  <li
                    key={w.submission.id}
                    className={cn(ROW, 'flex flex-wrap items-center justify-between gap-3')}
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <p className="font-bold">{w.learner}</p>
                      <p className="text-sm">
                        {unitName(w.unit.classNumber, w.unit.title)}
                        {w.submission.late ? `, ${t('late')}` : ''}
                      </p>
                      <p className="annot text-xs text-ink-soft">
                        {t('submittedAt', {
                          when: format.instant(new Date(w.submission.submittedAt!), zone),
                        })}
                      </p>
                    </div>
                    <Button asChild size="sm">
                      <Link href={`/teach/${code}/practice/${w.submission.id}`}>
                        {t('review', { name: w.learner })}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </TeachCard>

          <TeachCard id="by-learner" title={t('byLearner')}>
            {practice.learners.length === 0 ? (
              <p className="text-ink-soft">{t('noLearners')}</p>
            ) : (
              <div
                className="relative overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label={t('byLearner')}
              >
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <caption className="sr-only">{t('byLearner')}</caption>
                  <thead className={TABLE_HEAD}>
                    <tr>
                      <th scope="col" className="py-2 pr-4">
                        {t('learner')}
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        {t('progress')}
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        {t('pending')}
                      </th>
                      <th scope="col" className="py-2 pr-4">
                        {t('streak')}
                      </th>
                      <th scope="col" className="py-2">
                        {t('lastActivity')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {practice.learners.map((l) => (
                      <tr key={l.id} className="border-t border-rule align-top">
                        <th scope="row" className="py-3 pr-4 text-[0.9375rem] font-bold">
                          {l.name}
                        </th>
                        <td className="min-w-48 py-3 pr-4">
                          {l.progress ? (
                            <ClassProgress
                              done={l.progress.done}
                              total={l.progress.total}
                              label={t('progressValue', l.progress)}
                            />
                          ) : (
                            t('noRequired')
                          )}
                        </td>
                        <td className="py-3 pr-4 tabular-nums">{l.pending}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {t('streakValue', {
                            current: l.streak.current,
                            longest: l.streak.longest,
                          })}
                        </td>
                        <td className="py-3">
                          {l.lastActivity
                            ? format.instant(new Date(l.lastActivity), zone)
                            : t('never')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TeachCard>

          <div className={cn('grid gap-5 lg:items-start', correcting && 'lg:grid-cols-2')}>
            <TeachCard id="units" title={t('units')}>
              <ul className="flex flex-col">
                {practice.units.map(({ unit, opensAt, dueAt }) => (
                  <li
                    key={unit.id}
                    className="flex flex-col gap-0.5 border-t border-rule py-3 first:border-t-0 first:pt-0"
                  >
                    <p className="font-bold">
                      {unitName(unit.classNumber, unit.title)}
                      {unit.required === false && (
                        <span className="annot ml-2 text-xs text-ink-soft">{t('optional')}</span>
                      )}
                    </p>
                    <p className="text-sm text-ink-soft">
                      {t('window', {
                        opens: format.instant(new Date(opensAt), zone),
                        due: format.instant(new Date(dueAt), zone),
                      })}
                      , {t(`completion.${unit.completion}`)}
                    </p>
                  </li>
                ))}
              </ul>
            </TeachCard>

            {correcting && (
              <TeachCard id="correct" title={t('correctTitle')}>
                <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{t('correctHint')}</p>
                <CorrectionForm
                  batchId={batch.id}
                  code={batch.code}
                  learners={practice.learners.map((l) => ({ value: String(l.id), label: l.name }))}
                  units={practice.units.map(({ unit }) => ({
                    value: String(unit.id),
                    label: unitName(unit.classNumber, unit.title),
                  }))}
                />
              </TeachCard>
            )}
          </div>
        </>
      )}
    </div>
  )
}
