'use client'

import { ArrowRight, Lock } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useActionState, useId, useRef, useState } from 'react'

import { checkoutAction, type CheckoutFormState } from '@/app/(frontend)/actions/checkout'
import {
  ConsentField,
  FieldError,
  FormAlert,
  FormNotice,
  useFocusOnError,
} from '@/components/forms/fields'
import { contactLinks } from '@/components/site/contact-links'
import { useOffer } from '@/components/site/offer-context'
import { Button } from '@/components/ui/button'
import { intlLocales, type Locale } from '@/i18n/config'
import { cn } from '@/lib/utils'
import type { PaymentPlan } from '@/modules/enrollment/rules'
import { offerMoney } from '@/modules/payments/offer-money'
import type { QuoteView } from '@/modules/payments/quote-view'

import { ENROL_TITLE, EnrolCard, EnrolNav, NEXT_PILL, OPTION } from './shell'
import { EnrolSummary, type EnrolSummaryProps } from './summary'

/** A plan card's amount (board: 28px display type). */
const AMOUNT = 'font-display text-[1.75rem] leading-[1.1] font-bold tracking-[-0.02em] tabular-nums'

/**
 * Step 3 of enrolling: pay in full or in instalments (M26, D91; the board's
 * two plan cards), with an optional discount code priced on the server, the
 * terms, then the payment page — or pay offline. The summary beside it
 * follows the server's quote and the chosen plan, so what's shown is what
 * will be charged. The radio is `name="plan"` (`full` | `instalments`); the
 * Pay button's amount follows it through CSS too, so it is right without
 * JavaScript.
 */
export function PaymentForm({
  slug,
  code,
  backHref,
  initialQuote,
  resuming,
  initialPlan = 'full',
  holdMinutes,
  offlineHoldHours,
  summary,
}: {
  slug: string
  code: string
  backHref: string
  initialQuote: QuoteView
  /** Resuming a checkout whose seat is still held: its price (and any code) was fixed when it started. */
  resuming: boolean
  /** The plan picked first: the resumed checkout's own, else pay in full. */
  initialPlan?: PaymentPlan
  holdMinutes: number
  offlineHoldHours: number
  summary: Omit<EnrolSummaryProps, 'money'>
}) {
  const t = useTranslations('enrol.payment')
  const offer = useOffer()
  const ts = useTranslations('enrol.steps')
  const tc = useTranslations('checkout')
  const uid = useId()
  const locale = useLocale() as Locale
  const form = useRef<HTMLFormElement>(null)
  const [state, action, pending] = useActionState<CheckoutFormState, FormData>(checkoutAction, {
    status: 'idle',
  })
  useFocusOnError(form, state)
  const ready = state.status === 'idle' ? null : state
  const quote = ready?.quote ?? initialQuote
  const values = ready?.values ?? { code: '', consent: '', plan: initialPlan }
  const errors = ready?.fieldErrors ?? {}
  const [plan, setPlan] = useState<PaymentPlan>(initialPlan)
  // A fee that can't be split (e.g. a code covers it) offers only "Pay in full".
  const parts = quote.free ? null : quote.instalments
  const chosen: PaymentPlan = parts ? plan : 'full'
  const first = parts?.[0]
  const later = parts?.slice(1) ?? []

  return (
    <>
      <EnrolCard tone={summary.tone}>
        <h1 id="enrol-title" className={ENROL_TITLE}>
          {t('title')}
        </h1>
        <form
          ref={form}
          action={action}
          noValidate
          aria-busy={pending}
          className="group/pay flex flex-col gap-5"
        >
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="batch" value={code.toLowerCase()} />
          {resuming && (
            <p className="rounded-[0.875rem] bg-saffron-wash p-4 font-semibold">{t('resuming')}</p>
          )}
          {ready?.formError && (
            <div className="flex flex-col items-start gap-3">
              <FormAlert message={ready.formError} />
              {ready.blocked && (
                <Button asChild variant="outline">
                  <Link href={contactLinks.waitlist(slug, code)}>{t('waitlist')}</Link>
                </Button>
              )}
            </div>
          )}

          <div
            role="radiogroup"
            aria-label={t('planGroup')}
            className="grid grid-cols-[repeat(auto-fill,minmax(13.75rem,1fr))] gap-2.5"
          >
            <label className={OPTION}>
              <input
                type="radio"
                name="plan"
                value="full"
                defaultChecked={chosen === 'full'}
                onChange={() => setPlan('full')}
                className="sr-only"
                aria-labelledby={`${uid}-full`}
                aria-describedby={`${uid}-amount ${uid}-note`}
              />
              <span id={`${uid}-full`} className="text-[1.0625rem] font-bold">
                {t('payInFull')}
              </span>
              <span id={`${uid}-amount`} className={AMOUNT}>
                {quote.total}
              </span>
              <span id={`${uid}-note`} className="text-[0.8125rem] text-ink-soft">
                {quote.offer ? t('offerNote') : quote.free ? t('freeNote') : t('payInFullNote')}
              </span>
            </label>
            {parts && first && (
              <label className={OPTION}>
                <input
                  type="radio"
                  name="plan"
                  value="instalments"
                  defaultChecked={chosen === 'instalments'}
                  onChange={() => setPlan('instalments')}
                  className="sr-only"
                  aria-labelledby={`${uid}-parts`}
                  aria-describedby={`${uid}-first ${uid}-later`}
                />
                <span id={`${uid}-parts`} className="text-[1.0625rem] font-bold">
                  {t('instalments', { count: parts.length })}
                </span>
                <span id={`${uid}-first`} className={AMOUNT}>
                  {first.amount}
                </span>
                <span id={`${uid}-later`} className="text-[0.8125rem] text-ink-soft">
                  {t('instalmentsNote', {
                    rest: new Intl.ListFormat(intlLocales[locale], {
                      style: 'long',
                      type: 'conjunction',
                    }).format(
                      later.map((part) =>
                        t('instalmentPart', { amount: part.amount, date: part.due }),
                      ),
                    ),
                  })}
                </span>
              </label>
            )}
          </div>

          {quote.offer ? (
            <p className="rounded-[0.875rem] bg-saffron-wash p-4">
              <strong className="block">{t('offerTitle')}</strong>
              {t('offerBody', { fee: offer?.was ?? quote.base })}
            </p>
          ) : resuming ? (
            <p className="rounded-[0.875rem] bg-saffron-wash p-4">{t('priceLocked')}</p>
          ) : (
            <div>
              <label htmlFor="field-code" className="mb-1.5 block text-sm font-semibold">
                {t('codeLabel')}
              </label>
              <div className="flex gap-2">
                <input
                  id="field-code"
                  name="code"
                  defaultValue={values.code}
                  maxLength={40}
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={errors.code ? true : undefined}
                  aria-describedby={errors.code ? 'field-code-error' : undefined}
                  className="h-[3.125rem] w-full min-w-0 max-w-60 flex-1 rounded-md border border-input bg-paper px-3 font-bold tracking-wider focus:border-ink aria-invalid:border-destructive"
                />
                <Button
                  type="submit"
                  name="intent"
                  value="apply"
                  variant="outline"
                  className="h-[3.125rem]"
                >
                  {t('apply')}
                </Button>
              </div>
              <FieldError id="field-code-error" message={errors.code} />
              {ready?.notice && (
                <div className="flex flex-wrap items-center gap-3">
                  <FormNotice message={ready.notice} />
                  <Button
                    type="submit"
                    name="intent"
                    value="remove"
                    variant="link"
                    className="px-0"
                  >
                    {t('removeCode')}
                  </Button>
                </div>
              )}
            </div>
          )}

          {!quote.free && (
            <p className="flex items-center gap-3 rounded-[1rem] bg-paper p-4 text-sm text-ink-soft">
              <Lock aria-hidden className="size-5 shrink-0" />
              {t('secure')}
            </p>
          )}

          <ConsentField
            defaultChecked={values.consent === 'on'}
            error={errors.consent}
            label={tc.rich('consent', {
              terms: (chunks) => (
                <Link href="/terms" target="_blank" className="font-bold underline">
                  {chunks}
                </Link>
              ),
              refund: (chunks) => (
                <Link href="/refund-policy" target="_blank" className="font-bold underline">
                  {chunks}
                </Link>
              ),
            })}
          />

          <EnrolNav back={{ href: backHref, label: ts('back') }}>
            <Button
              type="submit"
              name="intent"
              value="pay"
              variant="accent"
              disabled={pending}
              className={cn(NEXT_PILL, 'max-sm:w-full')}
            >
              {quote.free ? (
                t('confirmFree')
              ) : first ? (
                <>
                  <span className="group-has-[[value=instalments]:checked]/pay:hidden">
                    {t('pay', { total: quote.total })}
                  </span>
                  <span className="hidden group-has-[[value=instalments]:checked]/pay:inline">
                    {t('pay', { total: first.amount })}
                  </span>
                </>
              ) : (
                t('pay', { total: quote.total })
              )}
              <ArrowRight aria-hidden />
            </Button>
          </EnrolNav>
          <p className="-mt-2 text-[0.8125rem] text-ink-soft">
            {t('hold', { minutes: holdMinutes })}
          </p>

          {!quote.free && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-rule p-4 text-sm">
              <p className="max-w-[26rem] text-ink-soft">
                {t('offlineHint', { hours: offlineHoldHours })}
              </p>
              <Button
                type="submit"
                name="intent"
                value="offline"
                variant="outline"
                disabled={pending}
              >
                {t('payOffline')}
              </Button>
            </div>
          )}
        </form>
      </EnrolCard>
      <EnrolSummary
        {...summary}
        money={
          offer && quote.offer
            ? offerMoney(offer.was, t('offerName'))
            : {
                fee: quote.base,
                discount: quote.discount
                  ? { code: quote.code ?? '', amount: quote.discount }
                  : null,
                due: {
                  kind: 'dueToday',
                  amount: chosen === 'instalments' && first ? first.amount : quote.total,
                },
                instalments:
                  chosen === 'instalments' && parts ? parts.map((part) => part.amount) : null,
              }
        }
      />
    </>
  )
}
