import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

/**
 * The institute's WhatsApp community (Site settings' link, opens in a new tab):
 * the sidebar card of the Dashboard board, or a banner at the end of the
 * dashboard on phones, where the sidebar sits behind the menu.
 */
export async function CommunityLink({
  url,
  instituteName,
  variant,
  className,
}: {
  url: string
  instituteName: string
  variant: 'card' | 'banner'
  className?: string
}) {
  const t = await getTranslations('learner.community')
  const title = (
    <span className="text-sm leading-[1.4] font-semibold">
      {t('title', { name: instituteName })}
      <span className="sr-only"> {t('newTab')}</span>
    </span>
  )
  const label = (
    <span aria-hidden className="font-mono text-xs text-whatsapp">
      {t('label')}
    </span>
  )
  const join = (
    <span
      aria-hidden
      className="shrink-0 self-start rounded-full bg-whatsapp px-3 py-1.5 text-[0.8125rem] font-bold text-whatsapp-ink"
    >
      {t('join')}
    </span>
  )
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'on-black bg-community text-ink no-underline',
        variant === 'card'
          ? 'flex flex-col gap-2 rounded-[1.125rem] p-4'
          : 'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl p-4',
        className,
      )}
    >
      {variant === 'card' ? (
        <>
          {label}
          {title}
          {join}
        </>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            {label}
            {title}
          </span>
          {join}
        </>
      )}
    </a>
  )
}
