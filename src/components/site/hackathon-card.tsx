import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import type { Format } from '@/i18n/format'
import { cn } from '@/lib/utils'
import type { HackathonPhase } from '@/modules/hackathons/rules'
import type { Hackathon } from '@/payload-types'

/** An event's phase as a chip; the words carry the meaning. */
export async function PhaseChip({
  phase,
  className,
}: {
  phase: HackathonPhase
  className?: string
}) {
  const t = await getTranslations('hackathons.phase')
  const tone = {
    active: 'success',
    upcoming: 'info',
    review: 'notice',
    completed: 'outline',
  } as const
  return (
    <Chip tone={tone[phase]} className={cn('whitespace-nowrap', className)}>
      {t(phase)}
    </Chip>
  )
}

/** The code-brackets drawing on an event's icon tile (24px line drawing). */
export function HackathonGlyph({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" />
    </svg>
  )
}

/**
 * An event in a list (Services board's cards): an icon tile and its phase,
 * title, topic, difficulty, who can take part and its key date. Open events
 * are the black card; the whole card is the link.
 */
export async function HackathonCard({
  event,
  phase,
  format,
  note,
}: {
  event: Hackathon
  phase: HackathonPhase
  format: Format
  /** Extra line, e.g. the visitor's own entry status. */
  note?: string
}) {
  const t = await getTranslations('hackathons')
  const black = phase === 'active'
  return (
    <article
      className={cn(
        'group relative flex h-full w-full flex-col gap-3.5 rounded-2xl border p-7 transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1',
        black ? 'on-black border-transparent dark:border-rule' : 'border-rule bg-paper-raised',
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span
          aria-hidden
          className={cn(
            'flex size-12 items-center justify-center rounded-[0.875rem]',
            black ? 'bg-yellow text-black' : 'bg-black text-yellow',
          )}
        >
          <HackathonGlyph className="size-[1.375rem]" />
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <PhaseChip phase={phase} />
          <span className="annot text-ink-soft">{t(`difficulty.${event.difficulty}`)}</span>
        </div>
      </div>
      <h3 className="mt-2 text-[1.6875rem] leading-[1.15] tracking-[-0.02em]">
        <Link
          href={`/hackathons/${event.slug}`}
          className="decoration-[3px] underline-offset-4 after:absolute after:inset-0 after:rounded-2xl group-hover:underline"
        >
          {event.title}
        </Link>
      </h3>
      <p className="annot text-ink-soft">{event.topic}</p>
      <p className="line-clamp-3 leading-[1.6] text-ink-soft">{event.summary}</p>
      <dl
        className={cn(
          'mt-auto flex flex-col gap-1 border-t pt-3.5 text-sm',
          black ? 'border-ink/15' : 'border-rule',
        )}
      >
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-semibold">{t('whoShort')}</dt>
          <dd>{t(`eligibility.${event.eligibility}`)}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-semibold">
            {phase === 'upcoming' ? t('opensShort') : t('deadlineShort')}
          </dt>
          <dd>
            {format.instant(
              new Date(phase === 'upcoming' ? event.opensAt : event.closesAt),
              event.timezone,
            )}
          </dd>
        </div>
      </dl>
      {note && <p className="relative text-sm font-semibold">{note}</p>}
    </article>
  )
}
