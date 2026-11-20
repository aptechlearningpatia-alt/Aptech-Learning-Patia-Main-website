import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { CareerPrepForm } from '@/components/forms/teach-forms'
import { CareerPrepLabel } from '@/components/site/career-prep-label'
import { Crumbs } from '@/components/site/page-hero'
import { ROW, TEACH_CARD, TEACH_CARD_TITLE, TEACH_PAGE, TeachBand } from '@/components/teach/parts'
import { createFormat } from '@/i18n/format'
import { cn } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { careerPrepForLearner } from '@/modules/learning/career-prep'
import { teachingBatch } from '@/modules/learning/teaching'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachCareer'), robots: { index: false } }
}

/** One learner's career preparation for a batch's mentors and staff: one form per item. */
export default async function TeachCareerLearnerPage({
  params,
}: PageProps<'/teach/[code]/career/[learner]'>) {
  const { code, learner } = await params
  const user = await requireUser(`/teach/${code}/career/${learner}`)
  const payload = await getPayload({ config })
  const space = await teachingBatch(payload, user, code)
  if (!space) notFound()
  const prep = await careerPrepForLearner(payload, user, space.batch, Number(learner))
  if (!prep) notFound()
  const [t, tp, locale] = await Promise.all([
    getTranslations('teach.career'),
    getTranslations('careerPrep'),
    getLocale(),
  ])
  const format = createFormat(locale)
  const { batch } = space

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: batch.code, href: `/teach/${code}` },
          { label: t('title'), href: `/teach/${code}/career` },
          { label: prep.name },
        ]}
      />
      <TeachBand
        id="learner-title"
        tone={space.course.tone ?? null}
        label={t('learnerEyebrow', { code: batch.code })}
        title={prep.name}
        facts={t('learnerLede')}
      />

      <div className="grid gap-5 md:grid-cols-2">
        {prep.items.map((v) => (
          <section key={v.item} aria-labelledby={`prep-${v.item}`} className={TEACH_CARD}>
            <h2 id={`prep-${v.item}`} className={TEACH_CARD_TITLE}>
              {tp(`items.${v.item}`)}
            </h2>
            <div className={cn(ROW, 'flex flex-col gap-1')}>
              <p className="text-sm">
                <span className="font-bold">{t('now')}</span> <CareerPrepLabel view={v} />
              </p>
              <p className="annot text-xs text-ink-soft">
                {v.changedAt
                  ? t('changed', {
                      name: v.changedByName ?? '',
                      when: format.instant(new Date(v.changedAt), batch.timezone),
                    })
                  : t('notChanged')}
              </p>
            </div>
            <CareerPrepForm
              batchId={batch.id}
              code={batch.code}
              learnerId={prep.id}
              item={v.item}
              status={v.status}
              count={v.count}
              goal={v.goal}
              note={v.note}
            />
          </section>
        ))}
      </div>
    </div>
  )
}
