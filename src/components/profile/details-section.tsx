'use client'

import { Check, GraduationCap, Mail, Pencil, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, useEffect, useRef, useState } from 'react'

import { type ProfileFormState, saveProfileSectionAction } from '@/app/(frontend)/actions/profile'
import { Chip } from '@/components/blueprint/chip'
import {
  FormAlert,
  SelectField,
  TextAreaField,
  TextField,
  useFocusOnError,
} from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { PROFILE_PATH, type ProfileSection } from '@/modules/accounts/profile-rules'

import { PANEL_CLASS, ProfilePanelHead } from './panel-head'

/** One value the section shows (view mode). */
export type DetailItem = {
  name: string
  label: string
  value: string
  href?: string
  verified?: boolean
  /** Empty values offer "Add", which opens the form on this field. */
  addable?: boolean
}

/** One field of the section's form. */
export type DetailField =
  | {
      kind: 'text'
      name: string
      label: string
      value: string
      type?: 'text' | 'tel' | 'url'
      autoComplete?: string
      inputMode?: 'numeric'
      maxLength?: number
      placeholder?: string
      hint?: string
      required?: boolean
    }
  | { kind: 'textarea'; name: string; label: string; value: string; maxLength: number }
  | {
      kind: 'select'
      name: string
      label: string
      value: string
      hint?: string
      /** A blank first option ("Not set"), offered only while nothing is stored. */
      emptyLabel?: string
      options: { value: string; label: string }[]
    }
  | { kind: 'email'; label: string; value: string; verified: boolean }

const ICONS = { personal: UserRound, education: GraduationCap, contact: Mail }
const idle: ProfileFormState = { status: 'idle' }

const FALLBACK_LINK =
  'hidden h-11 items-center gap-2 rounded-full border-[1.5px] border-rule-strong px-4 text-sm font-semibold nojs:inline-flex'

/**
 * One profile section (Personal details, Education & experience or Contact):
 * what we hold, an Edit button and the form in place. Without JavaScript,
 * Edit is a link that opens the form on the server.
 */
export function DetailsSection({
  section,
  title,
  description,
  editLabel,
  items,
  fields,
  startEditing,
}: {
  section: ProfileSection
  title: string
  description: string
  /** "Edit personal details" — the button's accessible name. */
  editLabel: string
  items: DetailItem[]
  fields: DetailField[]
  /** The form starts open (`?edit=<section>`). */
  startEditing: boolean
}) {
  const t = useTranslations('profile')
  const [state, formAction, pending] = useActionState(
    saveProfileSectionAction,
    idle,
    `${PROFILE_PATH}#${section}`,
  )
  const [editing, setEditing] = useState(startEditing)
  const [seen, setSeen] = useState(state)
  const [dismissed, setDismissed] = useState<ProfileFormState | null>(null)
  // A new result: an error keeps the form open, a save closes it.
  if (state !== seen) {
    setSeen(state)
    setEditing(state.status === 'error')
  }
  const shown = state === dismissed ? idle : state

  const editRef = useRef<HTMLButtonElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  /** Where focus goes once the form opens or closes: 'first', a field name, or 'edit'. */
  const focusTarget = useRef<string | null>(null)
  useFocusOnError(formRef, shown)

  // After a save, focus goes back to Edit (the form has closed).
  useEffect(() => {
    if (state.status === 'done') editRef.current?.focus()
  }, [state])

  useEffect(() => {
    const target = focusTarget.current
    if (!target) return
    focusTarget.current = null
    if (target === 'edit') editRef.current?.focus()
    else if (target === 'first')
      formRef.current
        ?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')
        ?.focus()
    else document.getElementById(`profile-${target}`)?.focus()
  }, [editing])

  const open = (field?: string) => {
    focusTarget.current = field ?? 'first'
    setEditing(true)
  }
  const cancel = () => {
    focusTarget.current = 'edit'
    setDismissed(state)
    setEditing(false)
  }

  const Icon = ICONS[section]
  const fallbackHref = `${PROFILE_PATH}?edit=${section}#${section}`
  const errors = shown.status === 'error' ? shown.fieldErrors : {}
  const valueOf = (name: string, value: string) =>
    shown.status === 'error' ? (shown.values[name] ?? value) : value

  return (
    <section id={section} aria-labelledby={`${section}-title`} className={PANEL_CLASS}>
      <ProfilePanelHead
        icon={Icon}
        titleId={`${section}-title`}
        title={title}
        description={description}
        status={
          <span role="status" className="inline-flex">
            {shown.status === 'done' && !editing && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-wash px-3 py-1.5 text-[0.8125rem] font-bold text-saffron-deep">
                <Check aria-hidden className="size-3.5" strokeWidth={3} />
                {t('saved')}
              </span>
            )}
          </span>
        }
        actions={
          editing ? undefined : (
            <>
              <Button
                ref={editRef}
                type="button"
                variant="outline"
                aria-label={editLabel}
                onClick={() => open()}
                className="h-11 px-4 text-sm nojs:hidden"
              >
                <Pencil aria-hidden />
                {t('edit')}
              </Button>
              <a href={fallbackHref} aria-label={editLabel} className={FALLBACK_LINK}>
                <Pencil aria-hidden className="size-4" />
                {t('edit')}
              </a>
            </>
          )
        }
      />
      {editing ? (
        <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-[1.125rem]">
          <input type="hidden" name="section" value={section} />
          <FormAlert message={shown.status === 'error' ? shown.formError : undefined} />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.75rem),1fr))] gap-x-5 gap-y-4 [&_[id$=-error]:empty]:hidden [&_input]:bg-paper [&_label]:text-[0.8125rem] [&_label]:font-semibold [&_select]:bg-paper [&_textarea]:bg-paper">
            {fields.map((field) => {
              if (field.kind === 'email')
                return (
                  <div key="email" className="flex min-w-0 flex-col gap-1.5">
                    <p className="text-[0.8125rem] font-semibold">{field.label}</p>
                    <p className="flex flex-wrap items-center gap-2 text-[0.9375rem] font-semibold [overflow-wrap:anywhere]">
                      {field.value}
                      {field.verified && (
                        <Chip tone="notice" className="px-2 py-0.5 text-xs font-bold">
                          {t('verified')}
                        </Chip>
                      )}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {t.rich('fields.emailNote', {
                        link: (c) => (
                          <Link href="/support/new" className="font-semibold text-ink underline">
                            {c}
                          </Link>
                        ),
                      })}
                    </p>
                  </div>
                )
              if (field.kind === 'textarea')
                return (
                  <div key={field.name} className="col-span-full">
                    <TextAreaField
                      idPrefix="profile"
                      name={field.name}
                      label={field.label}
                      maxLength={field.maxLength}
                      defaultValue={valueOf(field.name, field.value)}
                      error={errors[field.name]}
                    />
                  </div>
                )
              if (field.kind === 'select')
                return (
                  <SelectField
                    key={field.name}
                    idPrefix="profile"
                    name={field.name}
                    label={field.label}
                    hint={field.hint}
                    emptyLabel={field.emptyLabel}
                    options={field.options}
                    defaultValue={valueOf(field.name, field.value)}
                    error={errors[field.name]}
                  />
                )
              return (
                <TextField
                  key={field.name}
                  idPrefix="profile"
                  name={field.name}
                  label={field.label}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  inputMode={field.inputMode}
                  maxLength={field.maxLength}
                  placeholder={field.placeholder}
                  hint={field.hint}
                  required={field.required}
                  defaultValue={valueOf(field.name, field.value)}
                  error={errors[field.name]}
                />
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button
              type="submit"
              disabled={pending}
              className="h-[2.875rem] px-5 text-[0.9375rem] font-bold"
            >
              {pending ? t('saving') : t('saveChanges')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={cancel}
              className="h-11 px-4 text-sm nojs:hidden"
            >
              {t('cancel')}
            </Button>
            <a href={`${PROFILE_PATH}#${section}`} className={FALLBACK_LINK}>
              {t('cancel')}
            </a>
          </div>
        </form>
      ) : (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-x-6 gap-y-[1.125rem]">
          {items.map((item) => (
            <div key={item.name} className="flex min-w-0 flex-col gap-1">
              <dt className="text-[0.8125rem] font-semibold text-ink-soft">{item.label}</dt>
              <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] [overflow-wrap:anywhere]">
                {item.value ? (
                  item.href ? (
                    <a
                      href={item.href}
                      className="font-semibold underline decoration-1 underline-offset-4 hover:decoration-2"
                    >
                      {item.value}
                    </a>
                  ) : (
                    <span className="font-semibold">{item.value}</span>
                  )
                ) : (
                  <span className="font-medium text-ink-soft">{t('notAdded')}</span>
                )}
                {item.verified && (
                  <Chip tone="notice" className="px-2 py-0.5 text-xs font-bold">
                    {t('verified')}
                  </Chip>
                )}
                {!item.value && item.addable && (
                  <>
                    <button
                      type="button"
                      onClick={() => open(item.name)}
                      aria-label={t('addLabel', { field: item.label })}
                      className="cursor-pointer py-1 text-sm font-bold text-ink underline underline-offset-4 nojs:hidden"
                    >
                      {t('add')}
                    </button>
                    <a
                      href={fallbackHref}
                      aria-label={t('addLabel', { field: item.label })}
                      className="hidden py-1 text-sm font-bold underline underline-offset-4 nojs:inline"
                    >
                      {t('add')}
                    </a>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
