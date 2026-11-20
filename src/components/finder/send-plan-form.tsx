'use client'

import { Check, Send } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, useEffect, useRef } from 'react'

import { type FinderPlanState, submitFinderPlan } from '@/app/(frontend)/actions/leads'
import {
  ConsentField,
  FormAlert,
  Honeypot,
  MobileField,
  TextField,
  TimezoneInput,
  useFocusOnError,
} from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { FINDER_QUESTIONS, type FinderAnswers, finderHref } from '@/modules/catalog/finder'

const idle: FinderPlanState = { status: 'idle' }

/** The board's field look on the green panel: darker wells, a ≥ 3:1 edge, 14px labels. */
const FIELDS =
  'flex flex-col gap-4 [&_[data-prefix]]:h-[3.125rem] [&_[data-prefix]]:rounded-[0.875rem] [&_[data-prefix]]:border-community-edge [&_[data-prefix]]:bg-community-well [&_input]:h-[3.125rem] [&_input]:rounded-[0.875rem] [&_input]:border-community-edge [&_input]:bg-community-well [&_label]:text-sm [&_label]:font-semibold [&_p[id$=-hint]]:text-community-soft [&_[id$=-error]:empty]:hidden'

/**
 * "Send this plan to my WhatsApp" (board "WHATSAPP"): name, number (Indian
 * mobile, or + and a country code), optional email and consent. Saves the
 * plan for an advisor to send by hand — nothing is sent automatically. The
 * answers travel as hidden fields; the server works the plan out again. After
 * sending, "Wrong number? Change it" corrects the same plan once. Works
 * without JavaScript (the permalink brings the visitor back to this form).
 */
export function SendPlanForm({ answers }: { answers: FinderAnswers }) {
  const t = useTranslations('finder.plan')
  const tf = useTranslations('forms')
  const [state, action, pending] = useActionState(
    submitFinderPlan,
    idle,
    finderHref(answers, { anchor: 'send-plan' }),
  )
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLDivElement>(null)
  useFocusOnError(form, state)

  // The submit button is gone once sent (or back when editing): move focus with the change.
  useEffect(() => {
    if (state.status === 'success') done.current?.focus()
    if (state.status === 'editing')
      form.current?.querySelector<HTMLInputElement>('input[name="phone"]')?.focus()
  }, [state])

  const values = state.status === 'error' || state.status === 'editing' ? state.values : {}
  const errors = state.status === 'error' ? state.fieldErrors : {}
  const token =
    state.status === 'editing'
      ? state.changeToken
      : state.status === 'error'
        ? state.values.changeToken
        : undefined

  return (
    <section
      id="send-plan"
      aria-labelledby="send-plan-title"
      className="on-black flex flex-col gap-4 rounded-[2rem] bg-community p-[clamp(1.375rem,3vw,2rem)] text-ink"
    >
      <p className="annot text-whatsapp">{t('label')}</p>
      <h2 id="send-plan-title" className="text-[1.75rem] leading-[1.15]">
        {t('title')}
      </h2>
      <form
        ref={form}
        action={action}
        aria-labelledby="send-plan-title"
        noValidate
        className="relative flex flex-col gap-3.5"
      >
        {FINDER_QUESTIONS.map((q) => (
          <input key={q} type="hidden" name={q} value={answers[q]} />
        ))}
        {state.status === 'success' ? (
          <div
            ref={done}
            role="status"
            tabIndex={-1}
            className="flex flex-col gap-2.5 rounded-[1.25rem] border border-whatsapp/35 bg-community-raised p-[1.125rem]"
          >
            <p className="flex items-center gap-2.5 text-lg font-bold">
              <span
                aria-hidden
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-whatsapp text-whatsapp-ink"
              >
                <Check className="size-4" strokeWidth={3} />
              </span>
              {t('successTitle', { name: state.firstName })}
            </p>
            <p className="text-[0.9375rem] leading-[1.55] text-community-soft">
              {t.rich(state.corrected ? 'correctedBody' : 'successBody', {
                masked: state.masked,
                number: (chunks) => (
                  <>
                    <span aria-hidden className="whitespace-nowrap">
                      {chunks}
                    </span>
                    <span className="sr-only">{t('numberEnding', { last4: state.last4 })}</span>
                  </>
                ),
              })}
              {state.email && <> {t('emailed', { email: state.email })}</>}
            </p>
            {state.changeToken && (
              <>
                <input type="hidden" name="changeToken" value={state.changeToken} />
                <button
                  type="submit"
                  name="intent"
                  value="edit"
                  disabled={pending}
                  className="min-h-10 self-start rounded-full border-[1.5px] border-ink/40 px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink"
                >
                  {t('change')}
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="text-[0.9375rem] leading-[1.55] text-community-soft">{t('lede')}</p>
            <FormAlert message={state.status === 'error' ? state.formError : undefined} />
            <Honeypot />
            <TimezoneInput />
            {token && <input type="hidden" name="changeToken" value={token} />}
            <div className={FIELDS}>
              <TextField
                idPrefix="plan"
                name="name"
                label={t('name')}
                autoComplete="name"
                required
                maxLength={120}
                defaultValue={values.name}
                error={errors.name}
              />
              <MobileField
                idPrefix="plan"
                name="phone"
                label={t('phone')}
                prefix={t('phonePrefix')}
                prefixHint={t('phonePrefixHint')}
                hint={t('phoneHint')}
                placeholder={t('phonePlaceholder')}
                defaultValue={values.phone}
                error={errors.phone}
              />
              <TextField
                idPrefix="plan"
                name="email"
                type="email"
                label={t('email')}
                hint={t('emailHint')}
                autoComplete="email"
                defaultValue={values.email}
                error={errors.email}
              />
            </div>
            <div className="text-sm leading-normal text-community-soft [&_[id$=-error]:empty]:hidden">
              <ConsentField
                idPrefix="plan"
                label={t.rich('consent', {
                  link: (chunks) => (
                    <Link href="/privacy" className="font-bold text-ink underline">
                      {chunks}
                    </Link>
                  ),
                })}
                error={errors.consent}
                defaultChecked={values.consent === 'on'}
              />
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={pending}
              className="h-[3.25rem] w-full bg-whatsapp text-base text-whatsapp-ink hover:bg-whatsapp/90"
            >
              <Send aria-hidden />
              {pending ? tf('sending') : t('submit')}
            </Button>
            <p className="text-[0.8125rem] leading-normal text-community-soft">{t('note')}</p>
          </>
        )}
      </form>
    </section>
  )
}
