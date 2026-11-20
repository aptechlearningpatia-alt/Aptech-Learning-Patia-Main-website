import { MessageCircle } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { Chip } from '@/components/blueprint/chip'
import { whatsappHref } from '@/lib/contact'
import { cn } from '@/lib/utils'
import type { SupportStatus } from '@/modules/support/rules'

/** The help pages' two columns: the main panel and a narrower aside that drops below it on small screens. */
export const SUPPORT_ROW = 'flex flex-wrap items-start gap-5'
/** The main column (board panel proportions, as on the profile). */
export const SUPPORT_MAIN = 'flex min-w-0 flex-[2_1_35rem] flex-col gap-5'
/** The aside column. */
export const SUPPORT_ASIDE = 'flex min-w-0 flex-[1_1_18rem] flex-col gap-5'

/** A request's status as a chip; the words carry the meaning, the colour repeats it. */
const STATUS_TONE = {
  open: 'info',
  in_progress: 'notice',
  resolved: 'success',
  closed: 'dashed',
} as const satisfies Record<SupportStatus, string>

/** A help request's status chip (Open, In progress, Solved, Closed). */
export async function StatusChip({
  status,
  className,
}: {
  status: SupportStatus
  className?: string
}) {
  const t = await getTranslations('support')
  return (
    <Chip
      tone={STATUS_TONE[status]}
      className={cn('shrink-0 px-2.5 py-[0.3125rem] text-xs font-bold', className)}
    >
      {t(`statuses.${status}`)}
    </Chip>
  )
}

/**
 * The aside of the help pages: how a request goes (three numbered steps, the
 * board's step tiles) and, when Site settings has a WhatsApp number, a chat
 * link for quick questions.
 */
export async function HowHelpWorks({ whatsappNumber }: { whatsappNumber?: string | null }) {
  const t = await getTranslations('support.how')
  const steps = ['ask', 'reply', 'close'] as const
  return (
    <>
      <section
        aria-labelledby="how-help-title"
        className="on-black flex flex-col gap-4 rounded-xl border border-transparent bg-paper p-6 leading-tight dark:border-rule"
      >
        <p className="annot text-xs text-yellow">{t('label')}</p>
        <h2 id="how-help-title" className="text-[1.375rem] leading-[1.15]">
          {t('title')}
        </h2>
        <ol className="flex flex-col gap-3.5">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-yellow font-mono text-sm font-bold text-black"
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <p className="flex flex-col gap-1">
                <strong className="text-[0.9375rem]">{t(`steps.${step}.title`)}</strong>
                <span className="text-sm leading-[1.45] text-ink-soft">
                  {t(`steps.${step}.body`)}
                </span>
              </p>
            </li>
          ))}
        </ol>
      </section>
      {whatsappNumber && (
        <section
          aria-labelledby="chat-title"
          className="flex flex-col gap-3 rounded-xl border border-rule bg-paper-raised p-6 leading-tight"
        >
          <h2 id="chat-title" className="text-[1.125rem] leading-[1.2]">
            {t('chatTitle')}
          </h2>
          <p className="text-sm leading-[1.5] text-ink-soft">{t('chatBody')}</p>
          <a
            href={whatsappHref(whatsappNumber, t('chatPrefill'))}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-rule-strong px-4 text-sm font-bold transition-colors duration-150 hover:border-ink"
          >
            <MessageCircle aria-hidden className="size-4" />
            {t('chatLink')}
            <span className="sr-only">{t('newTab')}</span>
          </a>
        </section>
      )}
    </>
  )
}
