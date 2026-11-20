import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { ViewerTime } from '@/components/site/viewer-time'
import { intlLocales, type Locale } from '@/i18n/config'
import { cn } from '@/lib/utils'
import type { SubjectTone } from '@/modules/catalog/tones'
import type { EnrolBatchFacts } from '@/modules/catalog/views'
import type { Course } from '@/payload-types'

export type EnrolSummaryProps = {
  /** Programme or course title (board: "AI & Machine Learning"). */
  title: string
  tone: SubjectTone | null
  /** Names the fee row: "Programme fee" or "Course fee". */
  kind: 'programme' | 'course'
  /** A level code (programme batch level, else an older course's level); null hides the row. */
  level: Course['level'] | null
  weeks: number | null
  /** The batch; null before one can be picked (step 1). */
  batch: Pick<
    EnrolBatchFacts,
    'type' | 'days' | 'time' | 'starts' | 'firstClassAt' | 'timezone' | 'inclusions'
  > | null
  /** Money rows; null hides them and the Payment row. */
  money: {
    fee: string
    discount: { code: string; amount: string } | null
    due: { kind: 'dueToday' | 'paid' | 'toPay'; amount: string }
    /** Paying in instalments (M26): every part's amount, in order ("₹11,667"); null or absent = pay in full. */
    instalments?: string[] | null
  } | null
  /** Done step only: the receipt number. */
  receipt?: string | null
  /** A line shown when there are no money rows (e.g. no open batch at this level). */
  notice?: string | null
  /** Read to screen readers after each change (step 1). */
  status?: string
}

/**
 * The batch's inclusions as one sentence, as on the board ("all phases for
 * your level, live sessions + recordings … and community access"): a
 * locale list, each item's first letter lower-cased unless it starts an
 * acronym ("AWS credits" stays).
 */
function inclusionList(items: string[], locale: Locale): string {
  const lower = items.map((item) =>
    /^\p{Lu}\p{Ll}/u.test(item)
      ? item[0]!.toLocaleLowerCase(intlLocales[locale]) + item.slice(1)
      : item,
  )
  return new Intl.ListFormat(intlLocales[locale], { style: 'long', type: 'conjunction' }).format(
    lower,
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-2.5 border-b border-rule py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

/**
 * The black "your plan" card beside every enrol step (board summary): the
 * programme, level, length, batch, start, how it's paid, the fee and what's
 * due — the batch's own fee, priced on the server. Glows in the programme's
 * colour.
 */
export function EnrolSummary({
  title,
  tone,
  kind,
  level,
  weeks,
  batch,
  money,
  receipt,
  notice,
  status,
}: EnrolSummaryProps) {
  const t = useTranslations('enrol.summary')
  const tl = useTranslations('labels')
  const locale = useLocale() as Locale
  return (
    <aside
      aria-label={t('label')}
      data-tone={tone ?? undefined}
      className={cn(
        'on-black flex min-w-0 flex-[2_1_20rem] flex-col gap-3.5 rounded-[1.75rem] border border-black bg-paper p-7 text-ink dark:border-rule',
        tone && 'tone-glow [--glow-size:60%_50%]',
      )}
    >
      <p className="annot text-yellow">{t('title')}</p>
      <h2 className="font-display text-2xl leading-[1.15] font-bold tracking-[-0.02em]">{title}</h2>
      <dl className="flex flex-col border-t border-rule leading-[1.25]">
        {level && <Row label={t('level')}>{tl(`level.${level}`)}</Row>}
        {weeks ? <Row label={t('duration')}>{t('weeks', { weeks })}</Row> : null}
        {batch && (
          <Row label={t('batch')}>
            <span className="flex flex-col items-end gap-0.5">
              <span>
                {batch.type
                  ? t('batchValue', { type: tl(`batchType.${batch.type}`), days: batch.days })
                  : batch.days}
              </span>
              <span>{batch.time}</span>
            </span>
          </Row>
        )}
        {batch && (
          <Row label={t('starts')}>
            <span className="flex flex-col items-end gap-0.5">
              <span>{batch.starts}</span>
              <ViewerTime
                instant={batch.firstClassAt}
                batchTimeZone={batch.timezone}
                className="text-[0.8125rem] text-ink-soft"
              />
            </span>
          </Row>
        )}
        {money && (
          <>
            <Row label={t('payment')}>
              {money.instalments?.length ? (
                <span className="flex flex-col items-end gap-0.5">
                  <span>{t('instalments', { count: money.instalments.length })}</span>
                  <span className="text-[0.8125rem] text-ink-soft tabular-nums">
                    {money.instalments.join(' + ')}
                  </span>
                </span>
              ) : (
                t('payInFull')
              )}
            </Row>
            <Row label={t('fee', { kind })}>
              <span className="tabular-nums">{money.fee}</span>
            </Row>
            {money.discount && (
              <Row label={t('discount', { code: money.discount.code })}>
                <span className="tabular-nums">−{money.discount.amount}</span>
              </Row>
            )}
            {receipt && <Row label={t('receipt')}>{receipt}</Row>}
            <div className="flex items-baseline justify-between gap-2.5 py-3.5">
              <dt className="font-bold">{t('due', { kind: money.due.kind })}</dt>
              <dd className="font-display text-[1.75rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
                {money.due.amount}
              </dd>
            </div>
          </>
        )}
      </dl>
      {notice && (
        <p className="rounded-[0.875rem] bg-paper-sunken px-4 py-3 text-[0.9375rem]">{notice}</p>
      )}
      <p className="text-[0.8125rem] leading-[1.55] text-ink-soft">
        {batch && batch.inclusions.length > 0 && (
          <>{t('included', { items: inclusionList(batch.inclusions, locale) })} </>
        )}
        {t.rich('refunds', {
          link: (chunks) => (
            <Link href="/refund-policy" className="text-ink underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
      {status !== undefined && (
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {status}
        </p>
      )}
    </aside>
  )
}
