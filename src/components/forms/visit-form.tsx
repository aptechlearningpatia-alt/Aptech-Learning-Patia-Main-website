'use client'

import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useEffect, useRef } from 'react'

import { bookClassVisit, type VisitState } from '@/app/(frontend)/actions/leads'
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

const initial: VisitState = { status: 'idle' }

const CHIP =
  'flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] border-rule-strong px-4 text-sm font-semibold transition-colors duration-150 hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus'

/** One class a visitor can sit in on: its name, time and next days. */
export type VisitClass = {
  type: string
  name: string
  time: string
  days: { value: string; label: string }[]
}

const privacyLink = (chunks: ReactNode) => (
  <Link href="/privacy" className="font-bold underline">
    {chunks}
  </Link>
)

/**
 * "Visit a live class" (D116): pick a class and one of its next days, then a
 * name and phone (email optional) and consent. Staff confirm by phone. On
 * success the confirmation takes focus and offers the next steps: a free
 * career call with an advisor and the batch timings.
 */
export function VisitForm({
  classes,
  preferred,
  advisorHref,
  timingsHref,
}: {
  classes: VisitClass[]
  /** The batch type to open on (from "Visit this class" on a timing card). */
  preferred?: string
  advisorHref: string
  timingsHref: string
}) {
  const t = useTranslations('forms')
  const tv = useTranslations('demoPage.visitForm')
  const [state, action, pending] = useActionState(bookClassVisit, initial)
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
        <p className="text-xl font-bold">{tv('successTitle')}</p>
        <p className="leading-[1.6]">
          {state.email
            ? tv('successBody', { visit: state.visit, email: state.email })
            : tv('successBodyPhone', { visit: state.visit })}
        </p>
        <p className="font-semibold">{tv('nextTitle')}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href={advisorHref}>
              {tv('nextAdvisor')} <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={timingsHref}>{tv('nextTimings')}</Link>
          </Button>
        </div>
      </div>
    )

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}
  const first = classes.find((c) => c.type === preferred) ?? classes[0]
  const checked = values.visit ?? (first?.days[0] ? `${first.type}|${first.days[0].value}` : '')
  return (
    <form
      ref={form}
      action={action}
      aria-labelledby="visit-form-title"
      className="relative flex flex-col gap-5 [&_[id$=-error]:empty]:hidden"
      noValidate
    >
      <h3 id="visit-form-title" className="text-title leading-[1.15]">
        {tv('title')}
      </h3>
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <Honeypot />
      <TimezoneInput />
      <fieldset aria-describedby={errors.visit ? 'visit-error' : undefined}>
        <legend className="mb-2.5 text-sm font-semibold">{tv('pick')}</legend>
        <div className="flex flex-col gap-4">
          {classes.map((c) => (
            <div key={c.type} className="flex flex-col gap-2">
              <p className="text-sm">
                <span className="font-semibold">{c.name}</span>{' '}
                <span className="text-ink-soft">{c.time}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {c.days.map((d) => {
                  const value = `${c.type}|${d.value}`
                  return (
                    <label key={value} className={CHIP}>
                      <input
                        type="radio"
                        name="visit"
                        value={value}
                        defaultChecked={checked === value}
                        aria-label={`${c.name}, ${d.label}`}
                        className="sr-only"
                      />
                      {d.label}
                    </label>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <FieldError id="visit-error" message={errors.visit} />
      </fieldset>
      <div className="grid gap-3.5 sm:grid-cols-2 [&_input]:bg-paper [&_label]:text-sm [&_label]:font-semibold">
        <TextField
          idPrefix="visit"
          name="name"
          label={t('fullName')}
          autoComplete="name"
          required
          maxLength={120}
          defaultValue={values.name}
          error={errors.name}
        />
        <TextField
          idPrefix="visit"
          name="phone"
          type="tel"
          label={t('phone')}
          autoComplete="tel"
          required
          defaultValue={values.phone}
          error={errors.phone}
        />
        <TextField
          idPrefix="visit"
          name="email"
          type="email"
          label={t('emailOptional')}
          autoComplete="email"
          defaultValue={values.email}
          error={errors.email}
        />
      </div>
      <ConsentField
        idPrefix="visit"
        defaultChecked={values.consent === 'on'}
        error={errors.consent}
        label={t.rich('consent', { link: privacyLink })}
      />
      <Button type="submit" size="lg" disabled={pending} className="self-start">
        {pending ? tv('sending') : tv('submit')}
      </Button>
    </form>
  )
}
