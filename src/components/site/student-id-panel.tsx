import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'

/**
 * The learner's own student ID on a black panel: a small label, the ID large
 * and a note on where to find it. On the welcome page (Auth board: yellow
 * mono ID) and M25's done step (`look="display"`, Enrol board: the ID in
 * white Bricolage) (D75).
 */
export function StudentIdPanel({
  studentId,
  note,
  look = 'mono',
  className,
}: {
  studentId: string
  note: string
  /** "mono" = yellow JetBrains Mono (Auth board); "display" = white Bricolage (Enrol board). */
  look?: 'mono' | 'display'
  className?: string
}) {
  const t = useTranslations('studentId')
  return (
    <div
      className={cn(
        'on-black flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-black bg-paper px-5 py-[1.125rem] text-ink sm:px-[1.375rem] sm:py-5 dark:border-rule',
        className,
      )}
    >
      <p className="flex flex-col gap-1.5">
        <span className="annot text-yellow">{t('yourId')}</span>
        <span
          translate="no"
          className={cn(
            'leading-none select-all',
            look === 'display'
              ? 'font-display text-h2 font-bold tracking-normal text-ink'
              : 'font-mono text-title font-medium tracking-[0.06em] text-yellow',
          )}
        >
          {studentId}
        </span>
      </p>
      <p className="max-w-[20rem] flex-[1_1_13.75rem] text-sm leading-[1.55] text-ink-soft">
        {note}
      </p>
    </div>
  )
}
