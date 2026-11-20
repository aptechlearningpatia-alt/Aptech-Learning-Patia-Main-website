import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'
import { Chip } from '@/components/blueprint/chip'
import { Crumbs } from '@/components/site/page-hero'
import { TABLE_HEAD, TEACH_PAGE, TeachBand, TeachCard, TeachEmpty } from '@/components/teach/parts'
import { homeFor, requireUser } from '@/modules/accounts/current-user'
import { attemptsForStaff } from '@/modules/evaluations/service'
import type { Course, User } from '@/payload-types'

type Props = PageProps<'/teach/evaluations/[slug]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('teachEvaluations'), robots: { index: false } }
}

/** Staff: one test's candidates — waiting for marks first, then by score — with rank and decisions. */
export default async function TeachEvaluationPage({ params }: Props) {
  const { slug } = await params
  const user = await requireUser(`/teach/evaluations/${slug}`)
  if (!hasRole(user, 'admin', 'staff')) redirect(homeFor(user.role))
  const data = await attemptsForStaff(await getPayload({ config }), slug)
  if (!data) notFound()
  const [t, te] = await Promise.all([
    getTranslations('teach.evaluations'),
    getTranslations('evaluation'),
  ])
  const { test, attempts, maxScore } = data

  return (
    <div className={TEACH_PAGE}>
      <Crumbs
        label={t('breadcrumb')}
        items={[
          { label: t('teaching'), href: '/teach' },
          { label: t('title'), href: '/teach/evaluations' },
          { label: test.title },
        ]}
      />
      <TeachBand
        id="candidates-title"
        label={(test.programme as Course).title}
        title={test.title}
        facts={te('checksRole', { role: test.role })}
      />
      {attempts.length === 0 ? (
        <TeachEmpty title={t('noAttempts')} />
      ) : (
        <TeachCard id="candidates" title={t('candidatesTitle', { count: attempts.length })}>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead>
                <tr className="border-b border-rule">
                  {(
                    ['rank', 'candidate', 'background', 'score', 'status', 'decision'] as const
                  ).map((key) => (
                    <th key={key} scope="col" className={`${TABLE_HEAD} px-2 py-2 font-semibold`}>
                      {t(`col.${key}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {attempts.map(({ attempt, rank }) => {
                  const candidate =
                    typeof attempt.user === 'object' ? (attempt.user as User | null) : null
                  return (
                    <tr key={attempt.id} className="border-b border-rule last:border-b-0">
                      <td className="px-2 py-3 font-mono tabular-nums">{rank ?? '–'}</td>
                      <td className="px-2 py-3">
                        <Link
                          href={`/teach/evaluations/${slug}/${attempt.reference}`}
                          className="font-semibold underline underline-offset-4"
                        >
                          {candidate?.name ?? t('notSignedIn')}
                        </Link>
                        <span className="block font-mono text-xs text-ink-soft">
                          {attempt.reference}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-ink-soft">
                        {[candidate?.background?.qualification, candidate?.background?.passingYear]
                          .filter(Boolean)
                          .join(', ') || '–'}
                      </td>
                      <td className="px-2 py-3 tabular-nums">
                        {attempt.status === 'scored'
                          ? t('scoreCell', {
                              score: attempt.totalScore ?? 0,
                              max: maxScore,
                              percent: attempt.percent ?? 0,
                            })
                          : t('mcqCell', { score: attempt.mcqScore ?? 0 })}
                      </td>
                      <td className="px-2 py-3">
                        <Chip tone={attempt.status === 'scored' ? 'success' : 'notice'}>
                          {te(`state.${attempt.status}`)}
                        </Chip>
                      </td>
                      <td className="px-2 py-3">
                        {attempt.readiness ? t(`decision.${attempt.readiness}`) : '–'}
                        {attempt.shortlisted && (
                          <Chip tone="solid" className="ml-2">
                            {t('shortlistedChip')}
                          </Chip>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </TeachCard>
      )}
    </div>
  )
}
