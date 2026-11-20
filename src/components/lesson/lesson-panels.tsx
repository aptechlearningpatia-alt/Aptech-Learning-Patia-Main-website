import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { RichText } from '@/components/content/rich-text'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import { cn } from '@/lib/utils'
import type { LessonMaterials, LessonResource } from '@/modules/learning/lesson-materials'
import type { UnitState } from '@/modules/learning/practice'

import { NotesViewer } from './notes-viewer'

/**
 * The Notes tab: the protected viewer while the viewer may read the lesson;
 * otherwise why not (paused for an overdue instalment, recording period over)
 * or that the lesson has no notes yet.
 */
export async function NotesPanel({
  notes,
  access,
  links,
}: {
  notes: LessonMaterials['notes']
  access: 'watch' | 'paused' | 'expired'
  links: { instalments: string | null; logIn: string }
}) {
  const t = await getTranslations('lesson.notes')
  if (!notes.pages) return <p className="py-2 text-ink-soft">{t('empty')}</p>
  if (access !== 'watch')
    return (
      <div className="flex flex-col items-start gap-3 rounded-[1.125rem] bg-paper p-5">
        <h2 className="font-display text-xl font-bold">{t(`closed.${access}.title`)}</h2>
        <p className="text-sm leading-[1.55] text-ink-soft">{t(`closed.${access}.body`)}</p>
        {access === 'paused' && links.instalments && (
          <Button asChild variant="outline" className="h-11 px-4 text-sm">
            <Link href={links.instalments}>{t('problem.instalments')}</Link>
          </Button>
        )}
      </div>
    )
  return <NotesViewer path={notes.path} pages={notes.pages} links={links} />
}

/** The board's dark chip: what kind of resource it is. */
async function resourceType(r: LessonResource) {
  const t = await getTranslations('lesson.resources')
  return r.format ? t(`format.${r.format}`) : (r.extension ?? t(`kind.${r.kind}`))
}

/** The Resources tab: the lesson's files (downloaded) and links (new tab), each through the materials route. */
export async function ResourcesPanel({ resources }: { resources: LessonResource[] }) {
  const t = await getTranslations('lesson.resources')
  const types = await Promise.all(resources.map(resourceType))
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-2xl font-bold">{t('title')}</h2>
      {resources.length === 0 ? (
        <p className="text-ink-soft">{t('empty')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {resources.map((r, i) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-2xl border border-rule bg-paper px-4 py-3.5"
              >
                <span
                  aria-hidden
                  className="min-w-16 rounded-lg bg-black px-2 py-[0.3125rem] text-center font-mono text-xs text-yellow"
                >
                  {types[i]}
                </span>
                <span className="flex min-w-0 flex-[1_1_15rem] flex-col gap-0.5">
                  <span className="text-[0.9375rem] leading-[1.35] font-semibold">
                    {r.title}
                    <span className="sr-only"> ({types[i]})</span>
                  </span>
                  {r.summary && <span className="text-[0.8125rem] text-ink-soft">{r.summary}</span>}
                </span>
                {/* The board's light pill: raised fill, hairline edge (darkens on hover).
                    Files download (the materials route signs a download link); links open in a new tab. */}
                <a
                  href={r.href}
                  {...(r.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="inline-flex h-[2.625rem] shrink-0 items-center justify-center rounded-full border border-rule bg-paper-raised px-4 text-sm font-semibold text-ink transition-[border-color,translate] duration-150 hover:border-ink motion-safe:hover:-translate-y-0.5"
                >
                  {t(`action.${r.kind}`)}
                  <span className="sr-only">{t(`actionLabel.${r.kind}`, { title: r.title })}</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="text-[0.8125rem] text-ink-soft">{t('note')}</p>
        </>
      )}
    </div>
  )
}

/** The board's filled status pill: in progress = yellow wash, handed in or accepted = green wash. */
const STATE_FILL = {
  not_started: 'bg-paper-sunken dark:bg-rule',
  locked: 'bg-paper-sunken dark:bg-rule',
  draft: 'bg-saffron-wash',
  changes_requested: 'bg-saffron-wash',
  submitted: 'bg-success-wash',
  accepted: 'bg-success-wash',
} as const satisfies Record<UnitState, string>

/**
 * The Assignment tab: the learner's practice unit for this lesson (M16) —
 * where they stand, when it opens or is due, who reviews it and its
 * questions — with the way into the unit's own page to answer it. Staff and
 * mentors see which units are linked.
 */
export async function AssignmentPanel({
  assignment,
  mentor,
  format,
  zone,
}: {
  assignment: LessonMaterials['assignment']
  mentor: string | null
  format: Format
  zone: string
}) {
  const t = await getTranslations('lesson.assignment')
  const tState = await getTranslations('practice.state')
  if (assignment.kind === 'preview')
    return (
      <div className="flex flex-col gap-2.5">
        <h2 className="font-display text-2xl font-bold">{t('previewTitle')}</h2>
        <p className="text-ink-soft">
          {assignment.units.length
            ? t('preview', {
                units: format.list(
                  assignment.units.map((u) => t('unit', { title: u.title, number: u.classNumber })),
                ),
              })
            : t('previewNone')}
        </p>
      </div>
    )
  const view = assignment.view
  if (!view)
    return (
      <div className="flex flex-col gap-2.5">
        <h2 className="font-display text-2xl font-bold">{t('previewTitle')}</h2>
        <p className="text-ink-soft">{t('none')}</p>
      </div>
    )
  const locked = view.state === 'locked'
  const facts = [
    locked
      ? { term: t('opens'), value: format.instant(new Date(view.opensAt), zone) }
      : { term: t('due'), value: format.instant(new Date(view.dueAt), zone) },
    view.completion === 'acceptance' && mentor
      ? { term: t('reviewedBy'), value: mentor }
      : { term: t('completeWhen'), value: t(`completion.${view.completion}`) },
    { term: t('handIn'), value: t(`answerFormat.${view.answerFormat}`) },
  ]
  return (
    <div className="flex flex-col gap-[1.125rem]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <p className="annot text-ink-soft">{t('label', { number: view.classNumber })}</p>
        <p
          className={cn(
            'rounded-full px-3 py-[0.3125rem] text-[0.8125rem] font-bold whitespace-nowrap text-ink',
            STATE_FILL[view.state],
          )}
        >
          {tState(view.state)}
        </p>
      </div>
      <h2 className="font-display text-[1.625rem] leading-[1.1] font-bold">{view.title}</h2>
      {view.notes && (
        <RichText
          data={view.notes as SerializedEditorState}
          className="max-w-none leading-[1.65] text-ink-soft"
        />
      )}
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.625rem),1fr))] gap-2">
        {facts.map((f) => (
          <div key={f.term} className="rounded-[0.875rem] bg-paper px-3.5 py-3">
            <dt className="annot text-ink-soft">{f.term}</dt>
            <dd className="mt-1 font-bold">{f.value}</dd>
          </div>
        ))}
      </dl>
      {view.questions.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-[1.1875rem] font-bold">{t('questions')}</h3>
          <ol className="flex flex-col gap-2">
            {view.questions.map((q, i) => (
              <li
                key={i}
                className="flex gap-3 rounded-[0.875rem] border border-rule bg-paper-raised px-3.5 py-3 text-[0.9375rem] leading-[1.5]"
              >
                <span
                  aria-hidden
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-paper-sunken font-mono text-xs font-bold dark:bg-rule"
                >
                  {i + 1}
                </span>
                {q}
              </li>
            ))}
          </ol>
        </div>
      )}
      {locked ? (
        <p className="text-sm text-ink-soft">
          {t('locked', {
            number: view.classNumber,
            when: format.instant(new Date(view.opensAt), zone),
          })}
        </p>
      ) : (
        <Button asChild className="h-12 self-start px-[1.375rem]">
          <Link href={view.href}>
            {t(`action.${view.state}`)}
            <ArrowRight aria-hidden className="size-4" strokeWidth={2.5} />
          </Link>
        </Button>
      )}
    </div>
  )
}
