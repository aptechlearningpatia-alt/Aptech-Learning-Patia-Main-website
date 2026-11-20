import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { LearnerHeader } from '@/components/learner/learner-header'
import { Crumbs } from '@/components/site/page-hero'

/**
 * The top of a help page (M33 part 2). Students are in the learner frame (the
 * support layout's LearnerShell) and get its LearnerHeader: breadcrumb or
 * label, h1, theme switch, bell and student ID, like /dashboard and /account.
 * Anyone else (an instructor) keeps the site's header and footer, with the
 * same breadcrumb, label and heading on the page colour.
 */
export async function SupportFrame({
  student,
  bell,
  eyebrow,
  title,
  crumbs,
  meta,
  children,
}: {
  student: boolean
  /** Show the bell (the learner has a board with announcements). */
  bell: boolean
  eyebrow?: string
  title: ReactNode
  /** Breadcrumb; the last item is the page itself (no href). */
  crumbs?: { label: string; href?: string }[]
  /** A line of facts under the h1 (a request's status, topic and reference). */
  meta?: ReactNode
  children: ReactNode
}) {
  if (student)
    return (
      <>
        <LearnerHeader
          eyebrow={eyebrow}
          title={title}
          crumbs={crumbs}
          meta={meta}
          bellHref={bell ? undefined : null}
        />
        {children}
      </>
    )
  const t = await getTranslations('learner')
  return (
    <div className="container-page flex flex-col gap-5 pt-10 pb-16 sm:pt-14">
      <header className="flex min-w-0 flex-col gap-2">
        {crumbs && <Crumbs label={t('breadcrumb')} items={crumbs} />}
        {eyebrow && <p className="annot text-xs text-ink-soft">{eyebrow}</p>}
        <h1 className="text-h2 leading-[1.1] break-words">{title}</h1>
        {meta}
      </header>
      {children}
    </div>
  )
}
