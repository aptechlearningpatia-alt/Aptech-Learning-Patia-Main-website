import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties, ReactNode } from 'react'

import { BrandLogo } from '@/components/site/brand-logo'
import { BrandStatement } from '@/components/blueprint/brand-statement'
import { getSiteSettings } from '@/modules/catalog/queries'

import { contactLinks } from './contact-links'
import { ThemeToggle } from './theme-toggle'

/** Position in the brand panel's one load animation. */
const step = (i: number) => ({ '--i': i }) as CSSProperties

/**
 * The account pages' frame (Auth board): a black brand panel — logo (home),
 * theme switch, the slogan, three points and a privacy note — beside the
 * page's own column. Side by side from 960px, stacked (panel first) below.
 * The site's header is hidden on these pages, so this is the page's `<main>`.
 */
export async function AuthShell({ children }: { children: ReactNode }) {
  const [settings, t, tn] = await Promise.all([
    getSiteSettings(),
    getTranslations('auth.panel'),
    getTranslations('nav'),
  ])
  const points = [t('point1'), t('point2'), t('point3')]
  return (
    <main id="main" className="grid flex-1 min-[60rem]:min-h-dvh min-[60rem]:grid-cols-2">
      <div className="on-black auth-rays flex min-w-0 flex-col justify-between gap-10 border-rule p-[clamp(1.75rem,4vw,3.5rem)] dark:border-b min-[60rem]:dark:border-r min-[60rem]:dark:border-b-0">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-display text-[1.4375rem] leading-none font-bold tracking-[-0.02em]"
          >
            <BrandLogo logo={settings.logo} name={settings.instituteName} />
          </Link>
          <ThemeToggle toDark={tn('toDark')} toLight={tn('toLight')} className="text-yellow" />
        </div>
        <div className="flex flex-col gap-[1.375rem]">
          <p className="font-display text-h1 leading-[1.15] font-bold tracking-[-0.02em]">
            <BrandStatement />
          </p>
          <ul className="flex flex-col gap-3 text-base leading-[1.25] text-ink/85">
            {points.map((point, i) => (
              <li key={i} className="stagger flex items-center gap-3" style={step(i)}>
                <span
                  aria-hidden
                  className="inline-flex size-[1.625rem] shrink-0 items-center justify-center rounded-sm bg-yellow text-[0.8125rem] font-extrabold text-black"
                >
                  {i + 1}
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="annot stagger text-ink-soft" style={step(3)}>
          {t('note')}
        </p>
      </div>
      <div className="flex min-w-0 items-center justify-center p-[clamp(1.75rem,4vw,3.5rem)]">
        <div className="flex w-full max-w-[28.75rem] flex-col gap-6">{children}</div>
      </div>
    </main>
  )
}

/** The pair of links between sign up and log in (the board's switch); both keep `next`. */
export async function AuthSwitch({
  current,
  next,
}: {
  current: 'register' | 'login'
  /** A safe path to come back to ('' = none). */
  next: string
}) {
  const t = await getTranslations('auth.switch')
  const query = next ? `?next=${encodeURIComponent(next)}` : ''
  const items = [
    { key: 'register', href: `/register${query}`, label: t('register') },
    { key: 'login', href: `/login${query}`, label: t('login') },
  ] as const
  return (
    <nav
      aria-label={t('label')}
      className="grid grid-cols-2 gap-1.5 rounded-full border border-rule bg-paper-raised p-1.5"
    >
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          scroll={false}
          aria-current={item.key === current ? 'page' : undefined}
          className="flex min-h-[2.875rem] items-center justify-center rounded-full px-4 text-[0.9375rem] font-semibold text-ink transition-colors duration-150 hover:bg-paper-sunken aria-[current=page]:bg-ink aria-[current=page]:text-paper-raised aria-[current=page]:hover:bg-ink"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}

/** "Not sure which programme yet? Talk to an advisor" (the career-call form, D66). */
export async function AdvisorCard() {
  const t = await getTranslations('auth.advisor')
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[1.125rem] border border-rule bg-paper-raised px-[1.125rem] py-4">
      <p className="flex-[1_1_12.5rem] text-sm text-ink-soft">{t('question')}</p>
      <Link
        href={contactLinks.advisor()}
        className="inline-flex items-center gap-1.5 text-sm font-bold underline underline-offset-[0.18em]"
      >
        {t('link')}
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </div>
  )
}
