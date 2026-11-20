'use client'

import { CircleAlert } from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useState, useSyncExternalStore } from 'react'

import { cn } from '@/lib/utils'

const inputClass =
  'w-full rounded-md border border-input bg-card px-3 text-body text-foreground transition-[border-color] duration-150 placeholder:text-muted-foreground hover:border-foreground focus:border-foreground aria-invalid:border-destructive'

/**
 * Inline error under a field, linked by aria-describedby. Never a toast. The
 * line is always reserved, so an error appearing never pushes the page down.
 */
export function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <p
      id={id}
      className="mt-1 flex min-h-5 items-start gap-1.5 text-sm font-semibold text-destructive"
    >
      {message && (
        <>
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {message}
        </>
      )}
    </p>
  )
}

type BaseProps = {
  name: string
  label: string
  error?: string
  defaultValue?: string
  required?: boolean
  hint?: string
  /** Keeps ids unique when the same form appears more than once on a page. */
  idPrefix?: string
}

/** The ids that describe a field (hint, error), or undefined when there are none. */
const describedBy = (...ids: (string | false | undefined | null)[]) =>
  ids.filter(Boolean).join(' ') || undefined

/** Labelled text input with inline error. */
export function TextField({
  name,
  label,
  error,
  defaultValue,
  required,
  hint,
  type = 'text',
  autoComplete,
  maxLength,
  readOnly,
  inputMode,
  placeholder,
  idPrefix = 'field',
}: BaseProps & {
  type?: 'text' | 'email' | 'tel' | 'url'
  autoComplete?: string
  maxLength?: number
  /** An example of what to type (never a substitute for the label). */
  placeholder?: string
  /** Shown but not editable (e.g. the sign-in email on the enrol details step). */
  readOnly?: boolean
  /** A number keypad on phones; the field stays `type="text"` (no spinner, no scroll-wheel changes). */
  inputMode?: 'numeric'
}) {
  const id = `${idPrefix}-${name}`
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        autoComplete={autoComplete}
        maxLength={maxLength}
        readOnly={readOnly}
        inputMode={inputMode}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && `${id}-hint`, error && `${id}-error`)}
        className={cn(
          inputClass,
          'h-12',
          readOnly &&
            'read-only:bg-paper-sunken read-only:text-ink-soft read-only:hover:border-input',
        )}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/**
 * A WhatsApp or mobile number with the board's "+91" box before it (M23). An
 * Indian mobile is typed as 10 digits; a number from elsewhere starts with +
 * and its country code, and the "+91" box steps aside while it does. The box
 * is described for screen readers (`prefixHint`); `hint` shows under the field.
 */
export function MobileField({
  name,
  label,
  prefix,
  prefixHint,
  hint,
  placeholder,
  error,
  defaultValue,
  idPrefix = 'field',
}: {
  name: string
  label: string
  prefix: string
  prefixHint: string
  hint?: string
  placeholder?: string
  error?: string
  defaultValue?: string
  idPrefix?: string
}) {
  const id = `${idPrefix}-${name}`
  const [international, setInternational] = useState(() =>
    (defaultValue ?? '').trim().startsWith('+'),
  )
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      <div className="flex gap-2">
        {!international && (
          <span
            aria-hidden
            data-prefix
            className="inline-flex h-12 shrink-0 items-center rounded-md border border-input bg-card px-3.5 font-semibold"
          >
            {prefix}
          </span>
        )}
        <input
          id={id}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={placeholder}
          defaultValue={defaultValue}
          onChange={(event) => setInternational(event.currentTarget.value.trim().startsWith('+'))}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(
            `${id}-prefix`,
            hint && `${id}-hint`,
            error && `${id}-error`,
          )}
          className={cn(inputClass, 'h-12 min-w-0 flex-1')}
        />
      </div>
      <p id={`${id}-prefix`} className="sr-only">
        {prefixHint}
      </p>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** Password input with a show/hide toggle (a real button, announced via aria-pressed). */
export function PasswordField({
  name,
  label,
  error,
  hint,
  autoComplete,
  showLabel,
  hideLabel,
  required,
  hintBesideLabel = false,
}: {
  name: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  autoComplete: 'current-password' | 'new-password'
  showLabel: string
  hideLabel: string
  /** Put the hint at the end of the label's line (the account pages keep every field the same height). */
  hintBesideLabel?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const id = `field-${name}`
  const describedBy =
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div>
      {hint && hintBesideLabel ? (
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <label htmlFor={id} className="font-bold">
            {label}
          </label>
          <p id={`${id}-hint`} className="text-[0.8125rem] text-muted-foreground">
            {hint}
          </p>
        </div>
      ) : (
        <>
          <label htmlFor={id} className="mb-1.5 block font-bold">
            {label}
          </label>
          {hint && (
            <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted-foreground">
              {hint}
            </p>
          )}
        </>
      )}
      <div className="flex">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(inputClass, 'h-12 rounded-r-none border-r-0')}
        />
        <button
          type="button"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
          className="h-12 shrink-0 rounded-r-md border border-input px-3 text-sm font-semibold hover:bg-foreground/[0.04]"
        >
          {visible ? hideLabel : showLabel}
        </button>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** A labelled checkbox (for preferences; consent has its own field). */
export function CheckboxField({
  name,
  label,
  defaultChecked,
  value,
}: {
  name: string
  label: ReactNode
  defaultChecked?: boolean
  value?: string
}) {
  const id = `field-${name}${value ? `-${value}` : ''}`
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
      <input
        id={id}
        name={name}
        value={value}
        type="checkbox"
        defaultChecked={defaultChecked}
        className="mt-0.5 size-5 shrink-0 accent-ink"
      />
      <span>{label}</span>
    </label>
  )
}

/** Success message after a form is done. */
export function FormNotice({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="status" className="rounded-lg bg-success-wash p-3 font-semibold">
      {message}
    </p>
  )
}

/** Labelled textarea with inline error. */
export function TextAreaField({
  name,
  label,
  error,
  defaultValue,
  required,
  maxLength,
  idPrefix = 'field',
}: BaseProps & { maxLength?: number }) {
  const id = `${idPrefix}-${name}`
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        rows={4}
        defaultValue={defaultValue}
        required={required}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(inputClass, 'py-2')}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/**
 * Labelled select with inline error. With `emptyLabel` a blank first option
 * means "nothing chosen"; without it there is no blank option and the first
 * option is preselected.
 */
export function SelectField({
  name,
  label,
  error,
  defaultValue,
  options,
  emptyLabel,
  hint,
  idPrefix = 'field',
}: BaseProps & { options: { value: string; label: string }[]; emptyLabel?: string }) {
  const id = `${idPrefix}-${name}`
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mb-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <select
        // React applies a select's defaultValue only when it mounts, and resets the form
        // after an action; a new key remounts it so a restored choice survives the reset.
        // "Nothing restored yet" and a restored empty choice ("Not sure yet") differ.
        key={defaultValue === undefined ? 'initial' : `restored:${defaultValue}`}
        id={id}
        name={name}
        defaultValue={defaultValue ?? (emptyLabel === undefined ? options[0]?.value : '')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hint && `${id}-hint`, error && `${id}-error`)}
        className={cn(inputClass, 'h-12 font-semibold')}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** Required consent checkbox with inline error. `idPrefix` keeps ids unique when two forms share a page. */
export function ConsentField({
  label,
  error,
  defaultChecked,
  idPrefix = 'field',
}: {
  label: ReactNode
  error?: string
  defaultChecked?: boolean
  idPrefix?: string
}) {
  const id = `${idPrefix}-consent`
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input
          id={id}
          name="consent"
          type="checkbox"
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-5 shrink-0 accent-ink"
        />
        <span>{label}</span>
      </label>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  )
}

/** Field bots fill and people never see; submissions with it set are dropped. */
export function Honeypot() {
  return (
    <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  )
}

const subscribe = () => () => {}
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const noZone = () => ''

/** The visitor's IANA timezone, so emails can show their local time. Empty before hydration. */
export function TimezoneInput() {
  const zone = useSyncExternalStore(subscribe, browserZone, noZone)
  return <input type="hidden" name="timezone" value={zone} />
}

/**
 * Form-level message shown above the fields (e.g. "Check the highlighted
 * fields"). It can take focus when no field has an error of its own.
 */
export function FormAlert({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p
      role="alert"
      tabIndex={-1}
      className="rounded-lg border border-destructive/30 bg-danger-wash p-3 font-semibold text-destructive"
    >
      {message}
    </p>
  )
}

/**
 * After a failed submit, moves focus to the first field with an error, else
 * to the form's alert: the submit button is disabled while sending, so focus
 * would otherwise drop back to the start of the page. `state` is the
 * action's latest result (a new object after every submit).
 */
export function useFocusOnError(
  form: RefObject<HTMLFormElement | null>,
  state: { status: string },
): void {
  useEffect(() => {
    if (state.status !== 'error') return
    const target =
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form.current?.querySelector<HTMLElement>('[role="alert"]')
    target?.focus()
  }, [form, state])
}
