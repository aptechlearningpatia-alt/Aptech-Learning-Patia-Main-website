'use client'

import { Check, Download, X } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import {
  createContext,
  type ReactNode,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

import { type RoadmapState, submitRoadmapRequest } from '@/app/(frontend)/actions/leads'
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
import { cn } from '@/lib/utils'
import { FINDER_PATH } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'
import { ROADMAP_EMAIL_LINK_DAYS, ROADMAP_LINK_MINUTES } from '@/modules/crm/rules'

/** A roadmap a visitor can ask for: the programme, its colour and its number of stages. */
export type RoadmapChoice = { slug: string; title: string; tone: SubjectTone; stages: number }

type RoadmapRequestApi = { open: (slug: string, opener: HTMLElement | null) => void }

const RoadmapRequestContext = createContext<RoadmapRequestApi | null>(null)

/** The no-JS address of a roadmap's form: the Resources page with that roadmap chosen. */
export const roadmapFormHref = (slug: string) => `/resources?roadmap=${slug}#get-roadmap`

/**
 * Holds the "Get the free PDF" dialog for the roadmap cards inside it (M32).
 * A RoadmapButton opens it as a modal <dialog> (focus moves to the first
 * field, Escape, ✕, Cancel or a click on the backdrop close it and focus
 * returns to the button). Each opening starts a fresh form.
 */
export function RoadmapRequestProvider({
  roadmaps,
  brand,
  children,
}: {
  roadmaps: RoadmapChoice[]
  brand: string
  children: ReactNode
}) {
  const t = useTranslations('resources.roadmaps.form')
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [current, setCurrent] = useState<{ slug: string; key: number } | null>(null)

  const open = useCallback((slug: string, from: HTMLElement | null) => {
    opener.current = from
    setCurrent((was) => ({ slug, key: (was?.key ?? 0) + 1 }))
  }, [])
  const close = () => dialog.current?.close()

  useEffect(() => {
    const el = dialog.current
    if (!el || !current || el.open) return
    el.showModal()
    el.querySelector<HTMLInputElement>('input[name="name"]')?.focus()
  }, [current])

  const choice = current && roadmaps.find((r) => r.slug === current.slug)
  return (
    <RoadmapRequestContext value={{ open }}>
      {children}
      <dialog
        ref={dialog}
        data-scroll-lock
        aria-labelledby="roadmap-dialog-title"
        aria-describedby="roadmap-dialog-desc"
        onClose={() => {
          setCurrent(null)
          opener.current?.focus()
        }}
        // A click on the backdrop lands on the dialog itself (its content has its own box).
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
        className="m-auto mt-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[33.75rem] overflow-y-auto rounded-[1.75rem] border border-rule bg-paper-raised text-ink shadow-lift backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:mt-[6.875rem] sm:max-h-[calc(100dvh-8.875rem)]"
      >
        {choice && current && (
          <div className="relative p-6 sm:p-[1.875rem]">
            <button
              type="button"
              onClick={close}
              aria-label={t('close')}
              className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition-colors duration-150 hover:border-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
            <RoadmapForm
              key={current.key}
              choice={choice}
              brand={brand}
              idPrefix="roadmap-dialog"
              headingLevel={2}
              onCancel={close}
            />
          </div>
        )}
      </dialog>
    </RoadmapRequestContext>
  )
}

/**
 * "Get the free PDF" on a roadmap card. Without JavaScript it is a GET form
 * that reloads the page with that roadmap's form open (#get-roadmap); with
 * JavaScript it opens the dialog instead. `children` is the button's text.
 */
export function RoadmapButton({ slug, children }: { slug: string; children: ReactNode }) {
  const api = useContext(RoadmapRequestContext)
  return (
    <form
      action="/resources#get-roadmap"
      method="get"
      onSubmit={(event) => {
        if (!api) return
        event.preventDefault()
        api.open(slug, event.currentTarget.querySelector('button'))
      }}
    >
      <input type="hidden" name="roadmap" value={slug} />
      <Button type="submit" aria-haspopup="dialog" className="h-[2.875rem] px-[1.125rem] text-sm">
        <Download aria-hidden />
        {children}
      </Button>
    </form>
  )
}

const initial: RoadmapState = { status: 'idle' }

/** The board's field look: 14px semibold labels, 50px paper-filled wells, rounder corners. */
const FIELD_LOOK =
  '[&_input]:h-[3.125rem] [&_input]:rounded-[0.875rem] [&_input]:bg-paper [&_input]:px-3.5 [&_label]:text-sm [&_label]:font-semibold'

/**
 * The roadmap request form (M32): name, Indian mobile number, email and
 * consent. It saves a roadmap inquiry; only then does the confirmation show
 * a short-lived "Open the PDF now" link (the email carries a longer-lived
 * one). Errors appear inline and the first one takes focus; the
 * confirmation takes focus too. `idPrefix` names the title and description
 * (`<idPrefix>-title`, `<idPrefix>-desc`) so a dialog can point at them.
 * Without `onCancel` (the page's no-JS panel), Cancel and "Back to
 * resources" are links.
 */
export function RoadmapForm({
  choice,
  brand,
  idPrefix,
  headingLevel,
  onCancel,
}: {
  choice: RoadmapChoice
  brand: string
  idPrefix: string
  headingLevel: 2 | 3
  onCancel?: () => void
}) {
  const t = useTranslations('resources.roadmaps.form')
  const [state, action, pending] = useActionState(
    submitRoadmapRequest,
    initial,
    roadmapFormHref(choice.slug),
  )
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLDivElement>(null)
  useFocusOnError(form, state)

  // The fields disappear on success, so focus moves to the confirmation.
  useEffect(() => {
    if (state.status === 'success') done.current?.focus()
  }, [state.status])

  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const titleId = `${idPrefix}-title`
  const descId = `${idPrefix}-desc`
  const titleClass = 'text-[1.875rem] leading-[1.15] tracking-[-0.02em]'
  const back = onCancel ? (
    <button
      type="button"
      onClick={onCancel}
      className="min-h-11 self-start font-semibold underline underline-offset-[0.18em]"
    >
      {t('success.back')}
    </button>
  ) : (
    <Link
      href="/resources#roadmaps"
      className="inline-flex min-h-11 items-center self-start font-semibold underline underline-offset-[0.18em]"
    >
      {t('success.back')}
    </Link>
  )

  if (state.status === 'success') {
    return (
      <div ref={done} role="status" tabIndex={-1} className="flex flex-col gap-4 pr-12">
        <span
          aria-hidden
          className="flex size-14 items-center justify-center rounded-full bg-yellow text-black"
        >
          <Check className="size-7" strokeWidth={2.5} />
        </span>
        <Heading id={titleId} className={titleClass}>
          {t('success.title')}
        </Heading>
        <p id={descId} className="text-[0.9375rem] leading-[1.6] text-ink-soft">
          {t.rich('success.body', {
            programme: choice.title,
            email: state.email,
            strong: (chunks) => <strong className="text-ink">{chunks}</strong>,
          })}
        </p>
        <div className="flex flex-wrap gap-2.5">
          {state.pdfHref && (
            <Button asChild className="h-[3.125rem] px-[1.375rem]">
              <a href={state.pdfHref}>
                <Download aria-hidden />
                {t('success.open')}
              </a>
            </Button>
          )}
          <Button asChild variant="accent" className="h-[3.125rem] px-[1.375rem]">
            <Link href={FINDER_PATH}>{t('success.finder')}</Link>
          </Button>
        </div>
        {state.pdfHref && (
          <p className="text-sm text-ink-soft">
            {t('success.openNote', {
              minutes: ROADMAP_LINK_MINUTES,
              days: ROADMAP_EMAIL_LINK_DAYS,
            })}
          </p>
        )}
        {back}
      </div>
    )
  }

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const values = state.status === 'error' ? state.values : {}
  const phoneId = `${idPrefix}-phone`

  return (
    <form
      ref={form}
      action={action}
      aria-labelledby={titleId}
      aria-describedby={descId}
      noValidate
      // Error lines take room only once they have something to say.
      className="relative flex flex-col gap-4 [&_[id$=-error]:empty]:hidden"
    >
      <div className="flex flex-col gap-2.5 pr-13">
        <p className="on-black annot inline-flex items-center gap-2 self-start rounded-full px-3 py-[0.3125rem]">
          <span
            aria-hidden
            data-tone={choice.tone}
            className="size-[0.5625rem] rounded-full bg-tone"
          />
          {t('badge', { stages: choice.stages })}
        </p>
        <Heading id={titleId} className={titleClass}>
          {t('title', { programme: choice.title })}
        </Heading>
        <p id={descId} className="text-[0.9375rem] leading-[1.55] text-ink-soft">
          {t('lede')}
        </p>
      </div>

      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <Honeypot />
      <TimezoneInput />
      <input type="hidden" name="programme" value={choice.slug} />

      <div className={cn('flex flex-col gap-4', FIELD_LOOK)}>
        <TextField
          idPrefix={idPrefix}
          name="name"
          label={t('name')}
          autoComplete="name"
          required
          maxLength={120}
          defaultValue={values.name}
          error={errors.name}
        />
        <div>
          <label htmlFor={phoneId} className="mb-1.5 block">
            {t('phone')} <span className="sr-only">{t('phoneHint')}</span>
          </label>
          <div className="flex gap-2">
            <span
              aria-hidden
              className="inline-flex h-[3.125rem] items-center rounded-[0.875rem] border border-rule bg-paper-sunken px-3.5 font-semibold"
            >
              {t('phonePrefix')}
            </span>
            <input
              id={phoneId}
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder={t('phonePlaceholder')}
              required
              maxLength={20}
              defaultValue={values.phone}
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={errors.phone ? `${phoneId}-error` : undefined}
              className="w-full min-w-0 flex-1 rounded-md border border-input text-body text-foreground transition-[border-color] duration-150 placeholder:text-muted-foreground hover:border-foreground focus:border-foreground aria-invalid:border-destructive"
            />
          </div>
          <FieldError id={`${phoneId}-error`} message={errors.phone} />
        </div>
        <TextField
          idPrefix={idPrefix}
          name="email"
          type="email"
          label={t('email')}
          autoComplete="email"
          required
          defaultValue={values.email}
          error={errors.email}
        />
      </div>

      <div className="text-sm leading-normal">
        <ConsentField
          idPrefix={idPrefix}
          defaultChecked={values.consent === 'on'}
          error={errors.consent}
          label={t.rich('consent', {
            name: brand,
            link: (chunks) => (
              <Link href="/privacy" className="font-semibold underline">
                {chunks}
              </Link>
            ),
          })}
        />
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={pending} className="h-[3.25rem] flex-[1_1_13.75rem]">
          <Download aria-hidden />
          {pending ? t('sending') : t('submit')}
        </Button>
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="h-[3.25rem] px-[1.375rem]"
          >
            {t('cancel')}
          </Button>
        ) : (
          <Button asChild variant="outline" className="h-[3.25rem] px-[1.375rem]">
            <Link href="/resources#roadmaps">{t('cancel')}</Link>
          </Button>
        )}
      </div>
    </form>
  )
}
