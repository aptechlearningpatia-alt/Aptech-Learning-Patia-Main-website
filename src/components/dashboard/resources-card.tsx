import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import type { EnrolmentBoard, ResourceView } from '@/modules/learning/board'

import { CardFooter, CardLink, DashboardCard, ROWS_CLASS } from './card'

/** One material, through the materials route (access check; files get short-lived signed links). */
async function ResourceRow({ resource: r }: { resource: ResourceView }) {
  const t = await getTranslations('dashboard')
  const type = r.extension ?? t(`resources.kind.${r.kind}`)
  return (
    <li>
      <a
        href={`/dashboard/materials/${r.id}`}
        className="group flex items-center gap-3 rounded-md bg-paper p-3 no-underline dark:bg-paper-sunken"
      >
        <span
          aria-hidden
          className="shrink-0 rounded-sm bg-black px-2 py-1 font-mono text-xs text-yellow"
        >
          {type}
        </span>
        <span className="min-w-0 flex-1 text-[0.9375rem] leading-[1.3] font-semibold group-hover:underline">
          {r.title}
          <span className="sr-only"> ({type})</span>
        </span>
        <ArrowRight aria-hidden className="size-4 shrink-0" strokeWidth={2.25} />
      </a>
    </li>
  )
}

/**
 * "Learning resources": the three newest materials on the dashboard (link to
 * all of them), every material by syllabus module on the enrolment page.
 */
export async function ResourcesCard({
  board,
  variant,
}: {
  board: EnrolmentBoard
  variant: 'board' | 'space'
}) {
  const t = await getTranslations('dashboard')
  const count = board.resources.length
  return (
    <DashboardCard
      id={variant === 'board' ? 'resources' : 'materials'}
      title={t('resources.title')}
    >
      {count === 0 ? (
        <p className="text-sm text-ink-soft">{t('resources.empty')}</p>
      ) : variant === 'board' ? (
        <ul className={ROWS_CLASS}>
          {board.resources.slice(0, 3).map((r) => (
            <ResourceRow key={r.id} resource={r} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-5">
          {board.resourceGroups.map((group) => (
            <div key={group.module ?? '_general'} className="flex flex-col gap-2.5">
              <h3 className="text-base">{group.module ?? t('resources.general')}</h3>
              <ul className={ROWS_CLASS}>
                {group.items.map((r) => (
                  <ResourceRow key={r.id} resource={r} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {variant === 'board' && count > 0 && (
        <CardFooter>
          <CardLink href={`/dashboard/${board.enrolment.reference}#materials`}>
            {t('resources.all', { count })}
          </CardLink>
        </CardFooter>
      )}
    </DashboardCard>
  )
}
