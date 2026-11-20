import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'

import { contactLinks } from '@/components/site/contact-links'
import { LineIcon, OfferCard } from '@/components/site/offer-card'
import { Button } from '@/components/ui/button'
import { BookSlotButton, ServiceBooking } from '@/components/services/booking-dialog'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE } from '@/lib/time'
import { slotDays, SLOT_TIMES } from '@/modules/content/services'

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

/**
 * The three career services (D134): resume building, job readiness &
 * interview prep (mock interviews included) and career counselling.
 */
const SERVICES = [
  { key: 'resume', book: 'resume', icon: SERVICE_ICONS.resume },
  { key: 'readiness', book: 'mock', icon: SERVICE_ICONS.mock },
  { key: 'counselling', book: null, icon: SERVICE_ICONS.counselling },
] as const

/**
 * The career services as cards (no separate pages, M37): "Book a slot" opens
 * the booking dialog on this page; counselling opens "Talk to Advisor".
 */
export async function ServiceOffers() {
  const [t, locale] = await Promise.all([getTranslations('home.offers'), getLocale()])
  const format = createFormat(locale)
  const days = slotDays()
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
            title={t('servicesTitle')}
            lede={t('servicesLede', { count: SERVICES.length })}
          />
          <ul className="grid gap-5 md:grid-cols-3">
            {SERVICES.map((s) => (
              <li key={s.key} className="reveal flex">
                <OfferCard
                  id={`service-${s.key}`}
                  look="white"
                  icon={<LineIcon d={s.icon} />}
                  label={t(`services.${s.key}.when`)}
                  title={t(`services.${s.key}.title`)}
                  body={t(`services.${s.key}.body`)}
                  getLabel={t('youGet')}
                  get={t(`services.${s.key}.get`)}
                  action={
                    s.book ? (
                      <BookSlotButton service={s.book}>{t('cta.book')}</BookSlotButton>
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
            ))}
          </ul>
        </div>
      </section>
    </ServiceBooking>
  )
}

const STEPS = ['pick', 'reserve', 'call', 'start'] as const

/**
 * How it works as one path (D134): pick a course → reserve a seat → an
 * advisor calls → start classes. A numbered road across the page on wide
 * screens and down it on phones, ending in "Reserve a seat" (the seat dialog;
 * without JavaScript, the programmes).
 */
export async function HowItWorks() {
  const t = await getTranslations('home.offers')
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-24 py-24">
      <div className="container-page flex flex-col gap-10">
        <Head id="how-title" title={t('howTitle')} lede={t('howLede')} />
        <ol className="relative grid gap-8 md:grid-cols-4 md:gap-6">
          {/* The road: down the left edge on phones, across behind the stops from md. */}
          <span
            aria-hidden
            className="absolute top-6 bottom-6 left-6 w-0.5 bg-gradient-to-b from-yellow via-yellow/60 to-rule md:top-6 md:right-[12.5%] md:bottom-auto md:left-[12.5%] md:h-0.5 md:w-auto md:bg-gradient-to-r"
          />
          {STEPS.map((key, i) => (
            <li
              key={key}
              className="reveal relative flex gap-5 md:flex-col md:items-center md:text-center"
            >
              <span
                aria-hidden
                className={
                  i === STEPS.length - 1
                    ? 'relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full bg-yellow font-mono text-sm font-bold text-black'
                    : 'relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-yellow bg-paper font-mono text-sm font-bold text-ink'
                }
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-1.5 pt-1.5 md:max-w-[15rem] md:pt-0">
                <h3 className="text-h3">{t(`how.${key}.title`)}</h3>
                <p className="leading-[1.6] text-ink-soft">{t(`how.${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="reveal flex justify-center">
          <Button asChild size="lg">
            <Link href="/programmes" data-seat-claim>
              {t('howCta')} <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
