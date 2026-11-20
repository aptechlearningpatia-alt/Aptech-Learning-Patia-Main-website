import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { Chip } from '@/components/blueprint/chip'
import { Crumbs } from '@/components/site/page-hero'
import {
  TEACH_CARD,
  TEACH_CARD_TITLE,
  TEACH_PAGE,
  TeachBand,
  TeachEmpty,
} from '@/components/teach/parts'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { homeFor, requireUser } from '@/modules/accounts/current-user'
import { testsForStaff } from '@/modules/evaluations/service'
import type { Course } from '@/payload-types'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachEvaluations'), robots: { index: false } }
}

/** Staff: every career test with how many attempts wait for marks. */
export default async function TeachEvaluationsPage() {
  const user = await requireUser('/teach/evaluations')
  if (!hasRole(user, 'admin', 'staff')) redirect(homeFor(user.role))
  const [tests, t, te] = await Promise.all([
    testsForStaff(await getPayload({ config })),
    getTranslations('teach.evaluations'),
    getTranslations('evaluation'),
  ])
  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[{ label: t('teaching'), href: '/teach' }, { label: t('title') }]}
      />
      <TeachBand id="evaluations-title" label={t('label')} title={t('title')} facts={t('lede')}>
        <Button asChild variant="outline">
          <Link href="/admin/collections/career-tests/create">{t('newTest')}</Link>
        </Button>
      </TeachBand>
      {tests.length === 0 ? (
        <TeachEmpty title={t('none')} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-5">
          {tests.map(({ test, awaiting, scored, taking }) => (
            <li key={test.id} className="flex">
              <article className={cn(TEACH_CARD, 'w-full')}>
                <p className="flex flex-wrap gap-2">
                  <Chip>{(test.programme as Course).title}</Chip>
                  <Chip tone={test.status === 'published' ? 'success' : 'dashed'}>
                    {t(`testStatus.${test.status}`)}
                  </Chip>
                  {awaiting > 0 && (
                    <Chip tone="notice">{t('awaitingChip', { count: awaiting })}</Chip>
                  )}
                </p>
                <h2 className={TEACH_CARD_TITLE}>{test.title}</h2>
                <p className="text-sm text-ink-soft">
                  {te('checksRole', { role: test.role })} · {t('counts', { scored, taking })}
                </p>
                <div className="mt-auto pt-1">
                  <Button asChild>
                    <Link href={`/teach/evaluations/${test.slug}`}>
                      {t('openCandidates', { title: test.title })}
                    </Link>
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
