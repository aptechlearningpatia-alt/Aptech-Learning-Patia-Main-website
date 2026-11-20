'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useEffect, useRef, useState } from 'react'

import { type InquiryState, submitInquiry } from '@/app/(frontend)/actions/leads'
import { Button } from '@/components/ui/button'
import { CALLBACK_PATH } from '@/components/site/contact-links'
import { type InquiryType } from '@/modules/crm/rules'

import {
  ConsentField,
  FormAlert,
  Honeypot,
  SelectField,
  TextAreaField,
  TextField,
  TimezoneInput,
  useFocusOnError,
} from './fields'

const initial: InquiryState = { status: 'idle' }

const privacyLink = (chunks: ReactNode) => (
  <Link href="/privacy" className="font-bold underline">
    {chunks}
  </Link>
)

/**
 * The contact form for questions, callbacks, waitlists and "notify me".
 * Works without JavaScript; errors appear inline next to each field.
 */
export function InquiryForm({
  type,
  courseId,
  batchCode,
  sourcePage,
}: {
  type: InquiryType
  courseId?: number
  batchCode?: string
  sourcePage: string
}) {
  const t = useTranslations('forms')
  const tp = useTranslations('contactPage')
  const [state, action, pending] = useActionState(submitInquiry, initial)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const restored =
    state.status === 'error' ? (state.values.type as InquiryType | undefined) : undefined
  // The reply choice updates labels immediately; it starts from the last submitted value.
  const [choice, setChoice] = useState<InquiryType>(restored ?? type)

  if (state.status === 'success') {
    const waitlist = state.type === 'waitlist' || state.type === 'notify'
    return (
      <div role="status" className="space-y-4">
        <h2 className="text-h2 leading-[1.15]">{tp('successTitle')}</h2>
        <p className="max-w-[40rem] text-lede">
          {waitlist
            ? tp('successWaitlist', { name: state.name, email: state.email })
            : state.email
              ? tp('successBody', { name: state.name, email: state.email })
              : tp('successBodyPhone', { name: state.name })}
        </p>
        <a href={sourcePage} className="inline-block font-bold underline decoration-2">
          {tp('another')}
        </a>
      </div>
    )
  }

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}
  const selectedType = choice
  const askingType = type === 'question' || type === 'callback'
  const submitLabel =
    type === 'waitlist'
      ? tp('submitWaitlist')
      : type === 'notify'
        ? tp('submitNotify')
        : selectedType === 'callback'
          ? tp('submitCallback')
          : tp('submit')

  return (
    <form ref={form} action={action} className="relative space-y-6" noValidate>
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <Honeypot />
      <TimezoneInput />
      <input type="hidden" name="sourcePage" value={sourcePage} />
      {courseId && <input type="hidden" name="course" value={courseId} />}
      {batchCode && <input type="hidden" name="batch" value={batchCode} />}

      {askingType ? (
        <fieldset>
          <legend className="mb-2 font-bold">{t('requestType')}</legend>
          <div className="flex flex-wrap gap-3">
            {(['question', 'callback'] as const).map((value) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input px-4 font-semibold has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper-raised"
              >
                <input
                  type="radio"
                  name="type"
                  value={value}
                  defaultChecked={selectedType === value}
                  onChange={() => setChoice(value)}
                  className="accent-current"
                />
                {value === 'question' ? t('replyEmail') : t('replyCallback')}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <input type="hidden" name="type" value={type} />
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="name"
          label={t('name')}
          autoComplete="name"
          required
          maxLength={120}
          defaultValue={values.name}
          error={errors.name}
        />
        <TextField
          name="email"
          type="email"
          label={selectedType === 'callback' ? t('emailOptional') : t('email')}
          autoComplete="email"
          required={selectedType !== 'callback'}
          defaultValue={values.email}
          error={errors.email}
        />
      </div>
      <TextField
        name="phone"
        type="tel"
        label={selectedType === 'callback' ? t('phone') : t('phoneOptional')}
        autoComplete="tel"
        defaultValue={values.phone}
        error={errors.phone}
      />
      <TextAreaField
        name="message"
        label={
          selectedType === 'callback'
            ? t('callbackTime')
            : askingType
              ? t('message')
              : t('messageOptional')
        }
        maxLength={2000}
        defaultValue={values.message}
        error={errors.message}
      />
      <ConsentField
        label={t.rich('consent', { link: privacyLink })}
        error={errors.consent}
        defaultChecked={values.consent === 'on'}
      />

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t('sending') : submitLabel}
      </Button>
    </form>
  )
}

/**
 * "Request a call back" (D133): a callback inquiry with a name, a phone, an
 * optional email and the course they're curious about — nothing else, we
 * phone them. Shown in the call-back dialog on every page and on
 * /contact?type=callback without JavaScript; errors appear inline next to each field
 * (the first one takes focus), with no room kept for them until there is one,
 * so the card stays as compact as the design; on success the confirmation
 * replaces the fields and takes focus. It renders its own kicker and heading
 * (the form is named by the heading); the card around it belongs to the page.
 */
export function CareerCallForm({
  programmes,
  idPrefix = 'call',
  sourcePage = '/',
  defaultCourse,
}: {
  programmes: { id: number; title: string }[]
  /** Prefix for the ids inside, so the form can appear twice on a page (home section + advisor dialog). */
  idPrefix?: string
  /** The page the request was made from (analytics and the staff alert). */
  sourcePage?: string
  /** The programme picked first (the advisor dialog on a programme page). */
  defaultCourse?: number
}) {
  const titleId = idPrefix === 'call' ? 'career-call-title' : `${idPrefix}-career-call-title`
  const noteId = idPrefix === 'call' ? 'career-call-note' : `${idPrefix}-career-call-note`
  const t = useTranslations('forms')
  const tc = useTranslations('careerCall')
  const [state, action, pending] = useActionState(submitInquiry, initial, CALLBACK_PATH)
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLDivElement>(null)
  useFocusOnError(form, state)

  // The submit button disappears on success, so focus moves to the confirmation.
  useEffect(() => {
    if (state.status === 'success') done.current?.focus()
  }, [state.status])

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}

  return (
    <>
      <h2 id={titleId} className="text-title text-pretty">
        {tc('title')}
      </h2>
      <form
        ref={form}
        action={action}
        aria-labelledby={titleId}
        // Error lines take room only once they have something to say.
        className="relative flex flex-col gap-5 [&_[id$=-error]:empty]:hidden"
        noValidate
      >
        {state.status === 'success' ? (
          <div
            ref={done}
            role="status"
            tabIndex={-1}
            className="rounded-lg bg-success-wash p-[1.375rem] text-ink"
          >
            <p className="mb-1.5 text-lg font-bold">{tc('successTitle')}</p>
            <p className="text-[0.9375rem] leading-[1.6]">{tc('successBody')}</p>
          </div>
        ) : (
          <>
            <FormAlert message={state.status === 'error' ? state.formError : undefined} />
            <Honeypot />
            <TimezoneInput />
            <input type="hidden" name="type" value="callback" />
            <input type="hidden" name="sourcePage" value={sourcePage} />
            {/* The board's look for fields on this card: smaller labels, paper-filled wells. */}
            <div className="grid gap-x-3.5 gap-y-3.5 sm:grid-cols-2 [&_input]:bg-paper [&_label]:text-sm [&_label]:font-semibold [&_select]:bg-paper [&_select]:font-normal">
              <div className="sm:col-span-2">
                <TextField
                  idPrefix={idPrefix}
                  name="name"
                  label={t('fullName')}
                  autoComplete="name"
                  required
                  maxLength={120}
                  defaultValue={values.name}
                  error={errors.name}
                />
              </div>
              <TextField
                idPrefix={idPrefix}
                name="phone"
                type="tel"
                label={t('phone')}
                autoComplete="tel"
                required
                defaultValue={values.phone}
                error={errors.phone}
              />
              <TextField
                idPrefix={idPrefix}
                name="email"
                type="email"
                label={t('emailOptional')}
                autoComplete="email"
                defaultValue={values.email}
                error={errors.email}
              />
              <div className="sm:col-span-2">
                <SelectField
                  idPrefix={idPrefix}
                  name="course"
                  label={t('careerInterest')}
                  options={[
                    ...programmes.map((p) => ({ value: String(p.id), label: p.title })),
                    { value: '', label: t('anyCourse') },
                  ]}
                  defaultValue={
                    values.course ?? (defaultCourse ? String(defaultCourse) : undefined)
                  }
                  error={errors.course}
                />
              </div>
            </div>
            <ConsentField
              idPrefix={idPrefix}
              label={t.rich('consent', { link: privacyLink })}
              error={errors.consent}
              defaultChecked={values.consent === 'on'}
            />
            <div className="flex flex-wrap items-center gap-3.5">
              <Button type="submit" size="lg" disabled={pending} aria-describedby={noteId}>
                {pending ? t('sending') : tc('submit')}
              </Button>
              <p id={noteId} className="text-sm text-ink-soft">
                {tc('note')}
              </p>
            </div>
          </>
        )}
      </form>
    </>
  )
}
