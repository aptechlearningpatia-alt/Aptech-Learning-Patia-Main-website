'use client'

import { ArrowRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useActionState, useRef } from 'react'

import { type EnrolDetailsState, saveEnrolDetailsAction } from '@/app/(frontend)/actions/checkout'
import { FormAlert, TextField, useFocusOnError } from '@/components/forms/fields'
import { Button } from '@/components/ui/button'

import { EnrolNav, NEXT_PILL } from './shell'

/**
 * Step 2 of enrolling: the learner's name and phone, saved to their account
 * (the email is shown, not editable — it is their sign-in). Errors show
 * inline and focus moves to the first one.
 */
export function DetailsForm({
  slug,
  code,
  backHref,
  values,
}: {
  slug: string
  code: string
  backHref: string
  values: { name: string; email: string; phone: string }
}) {
  const t = useTranslations('enrol')
  const [state, action, pending] = useActionState<EnrolDetailsState, FormData>(
    saveEnrolDetailsAction,
    { status: 'idle' },
  )
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const current = state.status === 'error' ? state.values : values
  const errors = state.status === 'error' ? state.fieldErrors : {}

  return (
    <form ref={form} action={action} noValidate aria-busy={pending} className="flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="batch" value={code.toLowerCase()} />
      {state.status === 'error' && <FormAlert message={state.formError} />}
      {/* The board's fields: 14px semibold labels, 50px wells on the page colour; empty error lines hidden. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(13.75rem,1fr))] gap-x-3.5 gap-y-3.5 [&_[id$=-error]:empty]:hidden [&_input]:h-[3.125rem] [&_input]:bg-paper [&_label]:mb-1.5 [&_label]:text-sm [&_label]:font-semibold">
        <TextField
          name="name"
          label={t('details.name')}
          autoComplete="name"
          maxLength={120}
          required
          defaultValue={current.name}
          error={errors.name}
        />
        <TextField
          name="email"
          type="email"
          label={t('details.email')}
          autoComplete="email"
          readOnly
          defaultValue={values.email}
        />
        <TextField
          name="phone"
          type="tel"
          label={t('details.phone')}
          autoComplete="tel"
          maxLength={32}
          required
          defaultValue={current.phone}
          error={errors.phone}
        />
      </div>
      <EnrolNav back={{ href: backHref, label: t('steps.back') }}>
        <Button type="submit" variant="accent" disabled={pending} className={NEXT_PILL}>
          {t('steps.continue')}
          <ArrowRight aria-hidden />
        </Button>
      </EnrolNav>
    </form>
  )
}
