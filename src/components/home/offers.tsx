import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { getLocale, getTranslations } from 'next-intl/server'

import { contactLinks } from '@/components/site/contact-links'
import { LineIcon, OfferCard } from '@/components/site/offer-card'
import { Button } from '@/components/ui/button'
import { BookSlotButton, ServiceBooking } from '@/components/services/booking-dialog'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import {
  fillTokens,
  type ServiceAction,
  serviceBooking,
  type ServiceIcon,
  written,
} from '@/modules/content/page-content'
import { slotDays, SLOT_TIMES } from '@/modules/content/services'
import type { PageContent } from '@/payload-types'

import { SERVICE_ICONS } from './icons'

/** A home section's head: the h2 and, when there is one, a short lede (no labels or marked words, D134). */
function Head({ id, title, lede }: { id: string; title: string; lede?: string }) {
  return (
    <div className="reveal flex max-w-[45rem] flex-col gap-2.5">
      <h2 id={id} className="text-h2 leading-[1.1]">
        {title}
      </h2>
      {lede && <p className="text-lg leading-[1.6] text-ink-soft">{lede}</p>}
    </div>
  )
}

/** The built-in service cards, used while staff haven't written their own (D141). */
const DEFAULT_SERVICES = [
  { key: 'resume', action: 'book_resume', icon: 'resume' },
  { key: 'readiness', action: 'book_mock', icon: 'mock' },
  { key: 'counselling', action: 'advisor', icon: 'counselling' },
] as const

type ServicesContent = NonNullable<PageContent['home']>['services']
type HowContent = NonNullable<PageContent['home']>['how']

/**
 * The career services as cards (no separate pages, M37), from Page content
 * (D141): a booking action opens the slot dialog on this page; the others
 * open "Talk to Advisor". Left out when staff switch it off.
 */
export async function ServiceOffers({ content }: { content: ServicesContent }) {
  const [t, locale] = await Promise.all([getTranslations('home.offers'), getLocale()])
  if (content?.show === false) return null
  const format = createFormat(locale)
  const days = slotDays()
  const cards: {
    key: string
    action: ServiceAction
    icon: ServiceIcon
    when: string | null
    title: string
    body: string
    get: string | null
  }[] = content?.cards?.length
    ? content.cards.map((card, i) => ({
        key: card.id ?? String(i),
        action: card.action,
        icon: card.icon ?? 'counselling',
        when: written(card.when),
        title: card.title,
        body: card.body,
        get: written(card.get),
      }))
    : DEFAULT_SERVICES.map((s) => ({
        key: s.key,
        action: s.action,
        icon: s.icon,
        when: t(`services.${s.key}.when`),
        title: t(`services.${s.key}.title`),
        body: t(`services.${s.key}.body`),
        get: t(`services.${s.key}.get`),
      }))
  const lede = written(content?.lede)
  return (
    <ServiceBooking
      days={days.map((day) => ({ value: day, label: format.date(day, 'weekdayDayMonth') }))}
      times={SLOT_TIMES.map((slot) => ({
        value: slot.value,
        label: format.zonedTime(slot.value, DEFAULT_TIMEZONE, days[0]!),
      }))}
    >
      <section id="services" aria-labelledby="services-title" className="scroll-mt-24 pt-24">
        <div className="container-page flex flex-col gap-8">
          <Head
            id="services-title"
            title={written(content?.title) ?? t('servicesTitle')}
            lede={
              lede
                ? fillTokens(lede, { count: cards.length })
                : t('servicesLede', { count: cards.length })
            }
          />
          <ul className="grid gap-5 md:grid-cols-3">
            {cards.map((s) => {
              const book = serviceBooking(s.action)
              return (
                <li key={s.key} className="reveal flex">
                  <OfferCard
                    id={`service-${s.key}`}
                    look="white"
                    icon={<LineIcon d={SERVICE_ICONS[s.icon]} />}
                    label={s.when ?? undefined}
                    title={s.title}
                    body={s.body}
                    getLabel={t('youGet')}
                    get={s.get ?? undefined}
                    action={
                      book ? (
                        <BookSlotButton service={book}>{t('cta.book')}</BookSlotButton>
                      ) : (
                        <Button asChild>
                          <Link href={contactLinks.advisor()}>
                            {t('cta.advisor')} <ArrowRight aria-hidden />
                          </Link>
                        </Button>
                      )
                    }
                  />
                </li>
              )
            })}
          </ul>
        </div>
      </section>
    </ServiceBooking>
  )
}

const DEFAULT_STEPS = ['pick', 'reserve', 'call', 'start'] as const

/**
 * How it works as one path (D134): pick a course → reserve a seat → an
 * advisor calls → start classes. A numbered road across the page on wide
 * screens and down it on phones, ending in "Reserve a seat" (the seat dialog;
 * without JavaScript, the programmes).
 */
export async function HowItWorks({ content }: { content: HowContent }) {
  const t = await getTranslations('home.offers')
  if (content?.show === false) return null
  const steps = content?.steps?.length
    ? content.steps.map((step, i) => ({
        key: step.id ?? String(i),
        title: step.title,
        body: step.body,
      }))
    : DEFAULT_STEPS.map((key) => ({
        key,
        title: t(`how.${key}.title`),
        body: t(`how.${key}.body`),
      }))
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-24 py-24">
      <div className="container-page flex flex-col gap-10">
        <Head
          id="how-title"
          title={written(content?.title) ?? t('howTitle')}
          lede={written(content?.lede) ?? t('howLede')}
        />
        <ol
          className="relative grid gap-8 md:[grid-template-columns:repeat(var(--steps),minmax(0,1fr))] md:gap-6"
          style={
            { '--steps': steps.length, '--road-inset': `${50 / steps.length}%` } as CSSProperties
          }
        >
          {/* The road: down the left edge on phones, across behind the stops from md. */}
          <span
            aria-hidden
            className="absolute top-6 bottom-6 left-6 w-0.5 bg-gradient-to-b from-yellow via-yellow/60 to-rule md:top-6 md:right-[var(--road-inset)] md:bottom-auto md:left-[var(--road-inset)] md:h-0.5 md:w-auto md:bg-gradient-to-r"
          />
          {steps.map((step, i) => (
            <li
              key={step.key}
              className="reveal relative flex gap-5 md:flex-col md:items-center md:text-center"
            >
              <span
                aria-hidden
                className={
                  i === steps.length - 1
                    ? 'relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full bg-yellow font-mono text-sm font-bold text-black'
                    : 'relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-yellow bg-paper font-mono text-sm font-bold text-ink'
                }
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-1.5 pt-1.5 md:max-w-[15rem] md:pt-0">
                <h3 className="text-h3">{step.title}</h3>
                <p className="leading-[1.6] text-ink-soft">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="reveal flex justify-center">
          <Button asChild size="lg">
            <Link href="/programmes" data-seat-claim>
              {written(content?.button) ?? t('howCta')} <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
