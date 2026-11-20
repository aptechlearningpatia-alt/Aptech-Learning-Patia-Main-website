import { getTranslations } from 'next-intl/server'
import type { CSSProperties, ReactNode } from 'react'

import { BrandMark } from '@/components/blueprint/brand-mark'
import { QrCode } from '@/components/blueprint/qr-code'
import { cn } from '@/lib/utils'
import type { IdCardView } from '@/modules/accounts/id-card'
import { ID_CARD_DOWNLOAD_PATH } from '@/modules/accounts/id-card-rules'

import { IdCardActions } from './id-card-actions'

/** One labelled fact on the card (mono label over a bold value). */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="annot text-xs text-ink-soft">{label}</dt>
      <dd className="text-sm leading-[1.4] font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

/**
 * The learner's digital student ID card (board "Profile & student ID"): a black
 * card with the institute's name, the learner's initials and name, the student
 * ID, programme, level, batch and validity, and a QR code that opens the public
 * check; Download ID and Copy ID under it. The same in both themes.
 */
export async function IdCardPanel({
  card,
  brand,
  className,
  style,
}: {
  card: IdCardView
  brand: string
  className?: string
  style?: CSSProperties
}) {
  const t = await getTranslations('idCard')
  return (
    <div id="id-card" className={cn('flex min-w-0 flex-col gap-3.5', className)} style={style}>
      <section
        aria-labelledby="id-card-title"
        className="on-black card-rays flex flex-col gap-5 rounded-2xl border border-transparent p-6 text-ink shadow-lift dark:border-rule"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 font-display text-[1.1875rem] leading-none font-bold tracking-[-0.02em]">
            <BrandMark className="size-[1.625rem]" />
            {brand}
          </p>
          <h2
            id="id-card-title"
            className="annot shrink-0 rounded-full border border-yellow/55 px-[0.6875rem] py-[0.3125rem] text-xs text-yellow"
          >
            {t('title')}
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="flex size-[5.5rem] shrink-0 items-center justify-center rounded-full border-[3px] border-yellow bg-paper-sunken font-display text-[1.875rem] font-bold tracking-[-0.02em]"
          >
            {card.initials}
          </span>
          <p className="flex min-w-0 flex-col gap-1">
            <span className="font-display text-[1.6875rem] leading-[1.15] font-bold tracking-[-0.02em] [overflow-wrap:anywhere]">
              {card.name}
            </span>
            <span className="text-[0.8125rem] text-ink-soft">
              {t('learnerSince', { month: card.learnerSince })}
            </span>
          </p>
        </div>

        <p className="flex flex-col gap-1 rounded-[1rem] border border-rule bg-paper-raised px-4 py-3.5">
          <span className="annot text-xs text-ink-soft">{t('idLabel')}</span>
          <span
            id="id-card-number"
            translate="no"
            className="font-mono text-[1.875rem] leading-tight font-medium tracking-[0.08em] text-yellow"
          >
            {card.studentId}
          </span>
        </p>

        {card.programme ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
            <Fact label={t('programme')}>
              <span
                data-tone={card.programme.tone ?? undefined}
                className="flex items-center gap-[0.4375rem]"
              >
                {card.programme.tone && (
                  <span aria-hidden className="size-[0.5625rem] shrink-0 rounded-full bg-tone" />
                )}
                {card.programme.title}
              </span>
            </Fact>
            {card.level && <Fact label={t('level')}>{card.level}</Fact>}
            {card.batch && <Fact label={t('batch')}>{card.batch}</Fact>}
            <Fact label={t('validTill')}>{card.validUntil}</Fact>
          </dl>
        ) : (
          <p className="text-sm leading-[1.5] text-ink-soft">{t('inactiveNote')}</p>
        )}

        <div className="flex flex-wrap items-center gap-4 border-t border-rule pt-[1.125rem]">
          <a
            href={card.verifyPath}
            aria-label={t('qrLink', { id: card.studentId })}
            className="block size-[7.75rem] shrink-0 rounded-md bg-yellow p-2"
          >
            <QrCode size={card.qr.size} path={card.qr.path} className="size-full fill-black" />
          </a>
          <div className="flex min-w-0 flex-[1_1_8.75rem] flex-col gap-1.5">
            <p className="text-[0.9375rem] font-bold">{t('scan')}</p>
            <p className="text-[0.8125rem] leading-[1.5] text-ink-soft">{t('scanNote')}</p>
            <p className="inline-flex items-center gap-1.5 self-start rounded-full border border-yellow/55 px-2.5 py-1 text-xs font-bold">
              <span
                aria-hidden
                className={cn(
                  'size-[0.4375rem] rounded-full',
                  card.state === 'active' ? 'bg-yellow' : 'border border-yellow',
                )}
              />
              <span className="sr-only">{t('stateLabel')} </span>
              {t(`state.${card.state}`)}
            </p>
          </div>
        </div>
      </section>

      <IdCardActions
        studentId={card.studentId}
        fileName={card.fileName}
        downloadHref={ID_CARD_DOWNLOAD_PATH}
      />

      <p className="text-sm leading-[1.55] text-ink-soft">{t('note')}</p>
    </div>
  )
}
