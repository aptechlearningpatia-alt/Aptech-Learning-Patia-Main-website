import config from '@payload-config'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import type { ReactNode } from 'react'

import { BrandMark } from '@/components/blueprint/brand-mark'
import { cn } from '@/lib/utils'
import { getIdCheck } from '@/modules/accounts/id-card'
import { ID_CARD_TOKEN } from '@/modules/accounts/id-card-rules'
import { getSiteSettings } from '@/modules/catalog/queries'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  // Same for every code (no read here): the title says nothing about the ID.
  return {
    title: t('idCheck'),
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
  }
}

/** One fact in the check's details panel (mono label over the value). */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="annot text-xs text-ink-soft">{label}</dt>
      {children}
    </div>
  )
}

/**
 * The public check behind a student ID card's QR code (M28): whether the ID is
 * valid and its programme — never contact details.
 */
export default async function IdCheckPage({ params }: PageProps<'/id/[token]'>) {
  const { token } = await params
  if (!ID_CARD_TOKEN.test(token)) notFound()
  const [payload, locale, settings, t] = await Promise.all([
    getPayload({ config }),
    getLocale(),
    getSiteSettings(),
    getTranslations('idCheck'),
  ])
  const check = await getIdCheck(payload, token, locale)
  if (!check) notFound()
  const brand = settings.instituteName
  const active = check.state === 'active'
  const lede = t(`${check.state}.lede`, { brand, month: check.validUntil ?? '' })

  return (
    <div className="container-page pt-14 sm:pt-20">
      <div className="mx-auto flex max-w-[35rem] flex-col gap-8">
        <header className="flex flex-col gap-4">
          <p className="annot text-ink-soft">{t('label')}</p>
          <h1 className="text-h2">{t(`${check.state}.title`)}</h1>
          <p className="text-lede text-ink-soft">{lede}</p>
        </header>

        <section
          aria-label={t('detailsLabel')}
          className="on-black card-rays flex flex-col gap-5 rounded-2xl border border-transparent p-6 text-ink shadow-lift sm:p-8 dark:border-rule"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 font-display text-[1.1875rem] leading-none font-bold tracking-[-0.02em]">
              <BrandMark className="size-[1.625rem]" />
              {brand}
            </p>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-yellow/55 px-2.5 py-1 text-xs font-bold">
              <span
                aria-hidden
                className={cn(
                  'size-[0.4375rem] rounded-full',
                  active ? 'bg-yellow' : 'border border-yellow',
                )}
              />
              <span className="sr-only">{t('statusLabel')} </span>
              {t(`status.${check.state}`)}
            </p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-[1rem] border border-rule bg-paper-raised px-4 py-3.5 sm:col-span-2">
              <dt className="annot text-xs text-ink-soft">{t('id')}</dt>
              <dd
                translate="no"
                className="font-mono text-[1.875rem] leading-tight font-medium tracking-[0.08em] text-yellow"
              >
                {check.studentId}
              </dd>
            </div>
            {check.holder && (
              <Fact label={t('name')}>
                <dd className="font-display text-[1.6875rem] leading-[1.15] font-bold tracking-[-0.02em] [overflow-wrap:anywhere]">
                  {check.holder}
                </dd>
              </Fact>
            )}
            {check.programme && (
              <Fact label={t('programme')}>
                <dd
                  data-tone={check.programme.tone ?? undefined}
                  className="flex items-center gap-[0.4375rem] font-semibold [overflow-wrap:anywhere]"
                >
                  {check.programme.tone && (
                    <span aria-hidden className="size-[0.5625rem] shrink-0 rounded-full bg-tone" />
                  )}
                  {check.programme.title}
                </dd>
              </Fact>
            )}
            {check.validUntil && (
              <Fact label={t('validUntil')}>
                <dd className="font-semibold">{check.validUntil}</dd>
              </Fact>
            )}
          </dl>
        </section>

        <div className="flex flex-col gap-2 text-sm leading-[1.55] text-ink-soft">
          <p>{t('checkedOn', { date: check.checkedOn })}</p>
          <p>{t('privacy', { brand })}</p>
          <p>
            {t('questions')}{' '}
            <Link href="/contact" className="font-semibold text-ink underline decoration-2">
              {t('contact', { brand })}
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
