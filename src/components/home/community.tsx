import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * The WhatsApp community invitation on a deep green panel (the same in both
 * themes), with a few decorative chat bubbles. Shown only when site settings
 * have a community link. `copy` picks the words: the home page's or the
 * Resources page's ("New roadmaps and articles, straight to your phone.").
 */
export async function Community({
  url,
  instituteName,
  copy = 'home.community',
  className = 'pb-[6.875rem]',
}: {
  url: string
  instituteName: string
  copy?: 'home.community' | 'resources.community'
  /** The section's vertical padding. */
  className?: string
}) {
  const t = await getTranslations(copy)
  const incoming =
    'max-w-[82%] self-start rounded-[1.125rem_1.125rem_1.125rem_0.25rem] bg-community-raised px-4 py-3'
  return (
    <section
      id="community"
      aria-labelledby="community-title"
      className={cn('container-page', className)}
    >
      <div className="on-black flex flex-wrap items-center gap-10 rounded-3xl bg-community p-[clamp(1.75rem,4vw,3.5rem)] text-ink">
        <div className="flex min-w-0 flex-[1_1_26.25rem] flex-col gap-[1.125rem]">
          <p className="annot text-whatsapp">{t('label')}</p>
          <h2 id="community-title" className="text-h2">
            {t('title')}
          </h2>
          <p className="text-[1.0625rem] leading-[1.6] text-community-soft">
            {t('lede', { name: instituteName })}
          </p>
          <div className="flex flex-wrap items-center gap-3.5">
            <Button
              asChild
              size="lg"
              className="h-auto min-h-[3.375rem] bg-whatsapp px-7 py-3 text-base whitespace-normal text-whatsapp-ink hover:bg-whatsapp/90"
            >
              <a href={url} target="_blank" rel="noopener noreferrer">
                {t('join')}
              </a>
            </Button>
            <p className="text-sm text-community-soft">{t('note')}</p>
          </div>
        </div>
        <div aria-hidden className="flex min-w-0 flex-[1_1_22.5rem] flex-col gap-2.5">
          <p className={incoming}>
            <span className="annot mb-1 block text-whatsapp">{t('chatEventsLabel')}</span>
            {t('chatEvents')}
          </p>
          <p className="max-w-[78%] self-end rounded-[1.125rem_1.125rem_0.25rem_1.125rem] bg-community-reply px-4 py-3 text-community-reply-ink">
            {t('chatQuestion')}
          </p>
          <p className={incoming}>
            <span className="annot mb-1 block text-whatsapp">{t('chatReplyLabel')}</span>
            {t('chatReply')}
          </p>
        </div>
      </div>
    </section>
  )
}
