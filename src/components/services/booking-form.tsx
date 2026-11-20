'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useEffect, useRef } from 'react'

import { bookCareerSlot, type SlotBookingState } from '@/app/(frontend)/actions/leads'
import {
  ConsentField,
  FieldError,
  FormAlert,
  Honeypot,
  TextField,
  TimezoneInput,
  useFocusOnError,
} from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { INTERVIEW_ROUNDS } from '@/modules/crm/rules'
import type { ServiceKey } from '@/modules/content/services'

const initial: SlotBookingState = { status: 'idle' }

const CHIP =
  'flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] border-rule-strong px-4 text-sm font-semibold transition-colors duration-150 hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus'

/** A row of radio chips (works without JavaScript). */
function Chips({
  legend,
  name,
  options,
  checked,
  error,
}: {
  legend: string
  name: string
  options: { value: string; label: string }[]
  checked?: string
  error?: string
}) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-2.5 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o, i) => (
          <label key={o.value} className={CHIP}>
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={checked ? checked === o.value : i === 0}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
      <FieldError id={`${name}-error`} message={error} />
    </fieldset>
  )
}

const privacyLink = (chunks: ReactNode) => (
  <Link href="/privacy" className="font-bold underline">
    {chunks}
  </Link>
)

/**
 * "Book a slot" on a service page (M36, D110): a day and a time (India time),
 * the round or a resume link, the role, and contact details with consent.
 * No price is shown (D135): an advisor confirms the slot by phone. Errors appear inline (the first takes focus); on success a
 * confirmation replaces the form and takes focus.
 */
export function BookingForm({
  service,
  days,
  times,
}: {
  service: ServiceKey
  days: { value: string; label: string }[]
  times: { value: string; label: string }[]
}) {
  const t = useTranslations('forms')
  const tb = useTranslations('serviceBooking')
  const [state, action, pending] = useActionState(bookCareerSlot, initial)
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLDivElement>(null)
  useFocusOnError(form, state)
  useEffect(() => {
    if (state.status === 'success') done.current?.focus()
  }, [state.status])

  if (state.status === 'success')
    return (
      <div
        ref={done}
        role="status"
        tabIndex={-1}
        className="flex flex-col gap-3 rounded-2xl bg-success-wash p-6 text-ink"
      >
        <p className="text-xl font-bold">{tb('successTitle')}</p>
        <p className="leading-[1.6]">
          {state.email
            ? tb('successBody', { slot: state.slot, email: state.email })
            : tb('successBodyPhone', { slot: state.slot })}
        </p>
      </div>
    )

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}
  return (
    <form
      ref={form}
      action={action}
      aria-labelledby="book-title"
      className="relative flex flex-col gap-5 [&_[id$=-error]:empty]:hidden"
      noValidate
    >
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <Honeypot />
      <TimezoneInput />
      <input type="hidden" name="service" value={service} />
      <Chips
        legend={tb('day')}
        name="slotDay"
        options={days}
        checked={values.slotDay}
        error={errors.slot}
      />
      <Chips legend={tb('time')} name="slotTime" options={times} checked={values.slotTime} />
      {service === 'mock' && (
        <Chips
          legend={tb('round')}
          name="interviewRound"
          options={INTERVIEW_ROUNDS.map((r) => ({ value: r, label: tb(`rounds.${r}`) }))}
          checked={values.interviewRound}
          error={errors.interviewRound}
        />
      )}
      <div className="grid gap-3.5 sm:grid-cols-2 [&_input]:bg-paper [&_label]:text-sm [&_label]:font-semibold">
        <TextField
          idPrefix="book"
          name="targetRole"
          label={tb('role')}
          required
          maxLength={120}
          defaultValue={values.targetRole}
          error={errors.targetRole}
        />
        {service === 'resume' && (
          <TextField
            idPrefix="book"
            name="resumeUrl"
            type="url"
            label={tb('resumeLink')}
            placeholder="https://"
            defaultValue={values.resumeUrl}
            error={errors.resumeUrl}
          />
        )}
        <TextField
          idPrefix="book"
          name="name"
          label={t('fullName')}
          autoComplete="name"
          required
          maxLength={120}
          defaultValue={values.name}
          error={errors.name}
        />
        <TextField
          idPrefix="book"
          name="email"
          type="email"
          label={t('emailOptional')}
          autoComplete="email"
          defaultValue={values.email}
          error={errors.email}
        />
        <TextField
          idPrefix="book"
          name="phone"
          type="tel"
          label={t('phone')}
          autoComplete="tel"
          required
          defaultValue={values.phone}
          error={errors.phone}
        />
      </div>
      <ConsentField
        idPrefix="book"
        defaultChecked={values.consent === 'on'}
        error={errors.consent}
        label={t.rich('consent', { link: privacyLink })}
      />
      <Button type="submit" size="lg" disabled={pending} className="self-start">
        {pending ? tb('sending') : tb('submit')}
      </Button>
    </form>
  )
}
