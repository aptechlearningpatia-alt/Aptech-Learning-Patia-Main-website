'use client'

import { Button } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import {
  createContext,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useId,
  useRef,
  useState,
  useTransition,
} from 'react'

import type { AdminActionResult } from './actions'

const box: CSSProperties = {
  border: '1px solid var(--theme-elevation-150)',
  borderRadius: 'var(--style-radius-m)',
  padding: '14px',
  marginBottom: '16px',
  display: 'grid',
  gap: '10px',
}
const input: CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1px solid var(--theme-elevation-150)',
  borderRadius: 'var(--style-radius-s)',
  background: 'var(--theme-input-bg)',
  color: 'var(--theme-text)',
  font: 'inherit',
}

/** Each panel's id prefix, so the same field name can appear in several panels on one page. */
const FormScope = createContext('action')

type Success = Extract<AdminActionResult, { ok: true }>
/** Where a panel reports success: the surrounding ActionPanel, which outlives the panel itself. */
const SuccessNotice = createContext<((result: Success) => void) | null>(null)

/**
 * Container for a document's action panels. A panel often disappears once its
 * action succeeds (e.g. "Record payment" after the enrollment is confirmed),
 * so the success message is shown here instead.
 */
export function ActionPanel({ children }: { children: ReactNode }) {
  const [done, setDone] = useState<Success | null>(null)
  return (
    <div style={{ marginBottom: '24px' }}>
      {done && (
        <p
          role="status"
          style={{
            margin: '0 0 12px',
            padding: '10px 14px',
            fontWeight: 600,
            border: '1px solid var(--theme-success-500)',
            borderRadius: 'var(--style-radius-s)',
          }}
        >
          {done.message}
          {done.link && (
            <>
              {' '}
              <a href={done.link.href}>{done.link.label}</a>
            </>
          )}
        </p>
      )}
      <SuccessNotice.Provider value={setDone}>{children}</SuccessNotice.Provider>
    </div>
  )
}

/**
 * Panels sit inside Payload's own document form, so they can't be forms
 * themselves (nested forms are invalid HTML). Fields carry `data-name`
 * instead of `name`, which also keeps them out of Payload's save.
 */
type Fieldish = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

/** A value the panel sends without showing it (e.g. the document id). */
export function ActionValue({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" data-name={name} value={value} readOnly />
}

/** A labelled input for an admin action panel. */
export function ActionField({
  label,
  name,
  type = 'text',
  defaultValue,
  required,
  options,
  hint,
  accept,
  step,
}: {
  label: string
  name: string
  type?: 'text' | 'email' | 'date' | 'number' | 'file' | 'textarea' | 'select' | 'checkbox'
  defaultValue?: string
  required?: boolean
  options?: { value: string; label: string }[]
  hint?: string
  accept?: string
  /** Number inputs only: defaults to rupee amounts (0.01). */
  step?: string
}) {
  const id = `${useContext(FormScope)}-${name}`
  const common = {
    id,
    'data-name': name,
    'data-required': required ? '' : undefined,
    'aria-required': required || undefined,
  }
  if (type === 'checkbox')
    return (
      <label htmlFor={id} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <input type="checkbox" {...common} /> {label}
      </label>
    )
  return (
    <div style={{ display: 'grid', gap: '4px' }}>
      <label htmlFor={id} style={{ fontWeight: 600 }}>
        {label}
      </label>
      {type === 'textarea' ? (
        <textarea {...common} rows={3} defaultValue={defaultValue} style={input} />
      ) : type === 'select' ? (
        <select {...common} defaultValue={defaultValue} style={input}>
          {options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...common}
          type={type}
          defaultValue={defaultValue}
          accept={accept}
          step={type === 'number' ? (step ?? '0.01') : undefined}
          style={input}
        />
      )}
      {hint && <small style={{ color: 'var(--theme-elevation-600)' }}>{hint}</small>}
    </div>
  )
}

/** Gather a panel's fields into FormData for its server action. */
function collect(panel: HTMLElement): { data: FormData; missing: boolean } {
  const data = new FormData()
  let missing = false
  for (const el of panel.querySelectorAll<Fieldish>('[data-name]')) {
    const name = el.dataset.name!
    if (el instanceof HTMLInputElement && el.type === 'file') {
      if (el.files?.[0]) data.append(name, el.files[0])
    } else if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      if (el.checked) data.append(name, 'on')
    } else {
      data.append(name, el.value)
      if (el.dataset.required !== undefined && !el.value.trim()) missing = true
    }
  }
  return { data, missing }
}

/** Empty a panel's visible fields after it succeeded. */
function clear(panel: HTMLElement) {
  for (const el of panel.querySelectorAll<Fieldish>('[data-name]')) {
    if (el instanceof HTMLInputElement && (el.type === 'hidden' || el.type === 'date')) continue
    if (el instanceof HTMLSelectElement) continue
    if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = false
    else el.value = ''
  }
}

/**
 * One staff action in the admin panel: a titled group of fields that calls a
 * server action, shows the outcome inline (never a toast) and reloads the
 * document on success.
 */
export function ActionForm({
  title,
  description,
  action,
  submitLabel,
  children,
  danger,
}: {
  title?: string
  description?: ReactNode
  action: (form: FormData) => Promise<AdminActionResult>
  submitLabel: string
  children?: ReactNode
  danger?: boolean
}) {
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const scope = `action${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [result, setResult] = useState<AdminActionResult | null>(null)
  const [pending, startTransition] = useTransition()
  const notify = useContext(SuccessNotice)

  const submit = () => {
    const panel = ref.current
    if (!panel || pending) return
    const { data, missing } = collect(panel)
    if (missing) {
      setResult({ ok: false, error: 'Fill in the required fields.' })
      return
    }
    startTransition(async () => {
      const outcome = await action(data)
      if (outcome.ok && notify) {
        notify(outcome)
        setResult(null)
      } else setResult(outcome)
      if (outcome.ok) {
        clear(panel)
        router.refresh()
      }
    })
  }
  // Enter in a one-line field runs this action, not Payload's "Save".
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div ref={ref} role="group" aria-label={title || submitLabel} style={box} onKeyDown={onKeyDown}>
      {title && <strong>{title}</strong>}
      {description && <div style={{ color: 'var(--theme-elevation-650)' }}>{description}</div>}
      <FormScope.Provider value={scope}>{children}</FormScope.Provider>
      {result && (
        <p
          role={result.ok ? 'status' : 'alert'}
          style={{
            margin: 0,
            fontWeight: 600,
            color: result.ok ? 'var(--theme-success-750)' : 'var(--theme-error-750)',
          }}
        >
          {result.ok ? result.message : result.error}
          {result.ok && result.link && (
            <>
              {' '}
              <a href={result.link.href}>{result.link.label}</a>
            </>
          )}
        </p>
      )}
      <div>
        <Button
          type="button"
          onClick={submit}
          buttonStyle={danger ? 'secondary' : 'primary'}
          size="small"
          disabled={pending}
        >
          {pending ? 'Working…' : submitLabel}
        </Button>
      </div>
    </div>
  )
}

export const OFFLINE_METHOD_OPTIONS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi_direct', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
]

/** Today's date in India, for the "paid on" default. */
export const todayInIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

/** The fields every offline payment needs. */
export function OfflinePaymentFields() {
  return (
    <>
      <ActionField
        label="Method"
        name="method"
        type="select"
        options={OFFLINE_METHOD_OPTIONS}
        required
      />
      <ActionField
        label="Reference"
        name="reference"
        required
        hint="Bank or UPI reference, or your cash receipt number."
      />
      <ActionField
        label="Paid on"
        name="paidOn"
        type="date"
        defaultValue={todayInIndia()}
        required
      />
      <ActionField
        label="Proof (optional)"
        name="proof"
        type="file"
        accept="image/*,application/pdf"
        hint="Screenshot or PDF, up to 10 MB. Kept private."
      />
    </>
  )
}
