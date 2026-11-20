import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import { ViewerTime } from '@/components/site/viewer-time'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import { todayIn, weekdayOf, zoneAbbreviation } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { EnrolmentBoard } from '@/modules/learning/board'
import type { SessionView } from '@/modules/learning/queries'
import { JOIN_OPENS_MINUTES } from '@/modules/learning/rules'

import { CardFooter, CardLink, DashboardCard, ROWS_CLASS } from './card'

/**
 * One class (board: black date tile, "Class N: topic", time with the batch's
 * zone and the viewer's own). "Join class" appears only in the join window and
 * goes through the join route — the class link never reaches the page.
 */
export async function SessionRow({
  session: s,
  label,
  format,
}: {
  session: SessionView
  label?: string | null
  format: Format
}) {
  const t = await getTranslations('dashboard')
  const day = todayIn(s.timezone, new Date(s.startsAt))
  return (
    <li className="flex items-center gap-3.5 rounded-[1rem] bg-paper p-3 dark:bg-paper-sunken">
      <span
        aria-hidden
        className="on-black flex w-[3.25rem] shrink-0 flex-col items-center rounded-[0.75rem] bg-paper py-1.5 text-ink"
      >
        <span className="font-mono text-xs text-yellow uppercase">
          {format.weekdayName(weekdayOf(day))}
        </span>
        <span className="font-display text-xl leading-tight font-bold tabular-nums">
          {format.date(day, 'day')}
        </span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-[0.9375rem] leading-[1.3] font-semibold">
          <span className="sr-only">{format.date(day, 'weekdayDayMonth')}: </span>
          {t('classNumber', { n: s.number ?? 0 })}
          {s.topic ? `: ${s.topic}` : ''}
          {s.status === 'rescheduled' && (
            <Chip tone="notice" className="ml-2 align-middle text-xs">
              {t('sessions.moved')}
            </Chip>
          )}
        </p>
        <p className="text-[0.8125rem] text-ink-soft">
          {format.classTime(new Date(s.startsAt), new Date(s.endsAt), s.timezone)}
          {t('separator')}
          {t('sessions.online')}
        </p>
        <ViewerTime
          instant={s.startsAt}
          batchTimeZone={s.timezone}
          label="yourTime"
          className="text-[0.8125rem]"
        />
        {label && <p className="annot text-xs font-bold text-ink">{label}</p>}
        {s.join === 'open' && (
          <Button asChild size="sm" className="mt-1.5 self-start">
            <a href={`/dashboard/join/${s.id}`}>{t('joinNow')}</a>
          </Button>
        )}
      </div>
    </li>
  )
}

/** Every class of the batch, folded away: Class / When / Status, cancelled ones struck through. */
export async function FullSchedule({
  sessions,
  format,
}: {
  sessions: SessionView[]
  format: Format
}) {
  const t = await getTranslations('dashboard')
  const ahead = sessions.filter((s) => s.join !== 'over' && s.status !== 'cancelled')
  const name = (s: SessionView) =>
    `${s.number ? t('classNumber', { n: s.number }) : t('sessionState.cancelled')}${s.topic ? `: ${s.topic}` : ''}`
  const state = (s: SessionView) =>
    s.status === 'cancelled'
      ? 'cancelled'
      : s.join === 'over'
        ? 'done'
        : s.id === ahead[0]?.id
          ? 'next'
          : s.status === 'rescheduled'
            ? 'moved'
            : null
  return (
    <details className="group border-t border-rule pt-3">
      <summary className="cursor-pointer text-sm font-bold">
        {t('fullSchedule', { count: sessions.length })}
      </summary>
      <div className="relative mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t('fullSchedule', { count: sessions.length })}</caption>
          <thead className="annot text-xs text-ink-soft">
            <tr>
              <th scope="col" className="py-2 pr-4">
                {t('class')}
              </th>
              <th scope="col" className="py-2 pr-4">
                {t('when')}
              </th>
              <th scope="col" className="py-2">
                {t('statusLabel')}
              </th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => {
              const label = state(s)
              return (
                <tr key={s.id} className="border-t border-rule">
                  <td
                    className={cn(
                      'py-2 pr-4 font-semibold',
                      label === 'cancelled' && 'line-through',
                    )}
                  >
                    {name(s)}
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {format.instant(new Date(s.startsAt), s.timezone)}
                  </td>
                  <td className="py-2 text-ink-soft">{label ? t(`sessionState.${label}`) : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}

/**
 * "Upcoming sessions": the next three classes on the dashboard (with a link to
 * the full schedule), the next four on the enrolment page (with the whole
 * schedule folded below). Times name the batch's zone; the note says when the
 * Join button appears.
 */
export async function SessionsCard({
  board,
  variant,
  format,
}: {
  board: EnrolmentBoard
  variant: 'board' | 'space'
  format: Format
}) {
  const t = await getTranslations('dashboard')
  const rows = board.upcoming.slice(0, variant === 'board' ? 3 : 4)
  const held = board.sessions.filter((s) => s.status !== 'cancelled')
  return (
    <DashboardCard id={variant === 'board' ? 'sessions' : 'schedule'} title={t('sessions.title')}>
      {rows.length === 0 ? (
        <p className="text-sm text-ink-soft">
          {t(held.length ? 'sessions.allDone' : 'sessions.noClasses')}
        </p>
      ) : (
        <>
          <ol className={ROWS_CLASS}>
            {rows.map((s, i) => (
              <SessionRow
                key={s.id}
                session={s}
                format={format}
                label={variant === 'space' && i === 0 ? t('sessionState.next') : null}
              />
            ))}
          </ol>
          <p className="text-[0.8125rem] leading-[1.5] text-ink-soft">
            {t('sessions.note', {
              zone: zoneAbbreviation(
                board.batch.timezone,
                new Date(rows[0]!.startsAt),
                format.intl,
              ),
              minutes: JOIN_OPENS_MINUTES,
            })}
          </p>
        </>
      )}
      {variant === 'board' && held.length > 0 && (
        <CardFooter>
          <CardLink href={`/dashboard/${board.enrolment.reference}#schedule`}>
            {t('fullSchedule', { count: held.length })}
          </CardLink>
        </CardFooter>
      )}
      {variant === 'space' && board.sessions.length > 0 && (
        <FullSchedule sessions={board.sessions} format={format} />
      )}
    </DashboardCard>
  )
}
