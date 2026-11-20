'use client'

import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useEffect, useRef, useState } from 'react'

import { requestSeat, type SeatState } from '@/app/(frontend)/actions/leads'
import {
  ConsentField,
  FormAlert,
  Honeypot,
  TextField,
  TimezoneInput,
  useFocusOnError,
} from '@/components/forms/fields'
import { ART_ICONS } from '@/components/home/icons'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { BatchType, ProgrammeArt } from '@/modules/catalog/programmes'
import type { SubjectTone } from '@/modules/catalog/tones'

/** A course as the seat dialog shows it. */
export type SeatCourse = {
  id: number
  title: string
  tagline: string | null
  href: string
  tone: SubjectTone
  art: ProgrammeArt
}

/** Pages where the button stays out of the way: signing in, enrolling, learner and staff areas. */
const HIDDEN_ON =
  /^\/(enrol|dashboard|account|teach|login|register|verify-email|forgot-password|reset-password|welcome|checkout|receipts|payments|support|id|dev)(\/|$)/

const initial: SeatState = { status: 'idle' }

const privacyLink = (chunks: ReactNode) => (
  <Link href="/privacy" className="font-bold underline">
    {chunks}
  </Link>
)

function ArtIcon({ art }: { art: ProgrammeArt }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6"
      aria-hidden
    >
      <path d={ART_ICONS[art]} />
    </svg>
  )
}

/**
 * "Reserve a seat" (D118, D132): the header's yellow button (and the phone
 * bar's) opens a three-step dialog — pick a course, pick a batch type,
 * then a name and phone (email optional) with consent — saved as a seat
 * request that staff confirm by phone. Each choice moves straight to the next
 * step; on a course page that course is already picked. Any element with
 * data-seat-claim opens it (data-seat-course picks that course), such as the
 * course cards on the home page and a course page's first screen (D119);
 * without JavaScript those links are followed. No price is shown (D135).
 */
export function SeatClaim({
  courses,
  batchTypes,
  offerWas,
  show,
}: {
  courses: SeatCourse[]
  batchTypes: BatchType[]
  /** "₹49" while the introductory offer is on, else null. */
  offerWas: string | null
  /** False for signed-in staff, instructors and admins. */
  show: boolean
}) {
  const t = useTranslations('seatClaim')
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  /** Bumped on every opening, so the steps start fresh each time. */
  const [opened, setOpened] = useState(0)
  /** The course a "Claim your free seat" button elsewhere on the page picked (its address). */
  const [picked, setPicked] = useState<string | null>(null)
  const active = show && !HIDDEN_ON.test(pathname) && courses.length > 0

  useEffect(() => {
    const el = dialog.current
    if (el && opened && !el.open) el.showModal()
  }, [opened])

  // Any element with data-seat-claim opens the dialog (data-seat-course = that course's
  // address picks it). Without JavaScript, or where the dialog is off, its link is followed.
  useEffect(() => {
    if (!active) return
    const onClick = (event: globalThis.MouseEvent) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target instanceof Element ? event.target : null
      const trigger = target?.closest<HTMLElement>('[data-seat-claim]')
      if (!trigger) return
      event.preventDefault()
      opener.current = trigger
      setPicked(trigger.dataset.seatCourse ?? null)
      setOpened((n) => n + 1)
    }
    // Capture phase: before the link's own handler, so it sees the click as handled.
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [active])

  if (!active) return null
  const here =
    courses.find((c) => c.href === (picked ?? pathname.replace(/\/+$/, ''))) ??
    courses.find((c) => c.href === pathname.replace(/\/+$/, '')) ??
    null

  const close = () => dialog.current?.close()

  return (
    <>
      <dialog
        ref={dialog}
        data-scroll-lock
        aria-labelledby="seat-title"
        onClose={() => {
          const back = opener.current
          if (back?.isConnected) back.focus()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
        className="m-auto mt-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[40rem] overflow-y-auto rounded-[1.75rem] border border-rule bg-paper-raised text-ink shadow-lift backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:mt-[5rem] sm:max-h-[calc(100dvh-7rem)]"
      >
        {opened > 0 && (
          <div className="relative flex flex-col gap-5 p-6 sm:p-8">
            <button
              type="button"
              onClick={close}
              aria-label={t('close')}
              className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition-colors duration-150 hover:border-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
            <Steps
              key={opened}
              courses={courses}
              batchTypes={batchTypes}
              offerWas={offerWas}
              preset={here}
              sourcePage={pathname}
            />
          </div>
        )}
      </dialog>
    </>
  )
}

function Steps({
  courses,
  batchTypes,
  offerWas,
  preset,
  sourcePage,
}: {
  courses: SeatCourse[]
  batchTypes: BatchType[]
  offerWas: string | null
  preset: SeatCourse | null
  sourcePage: string
}) {
  const t = useTranslations('seatClaim')
  const tf = useTranslations('forms')
  const tl = useTranslations('labels')
  const [state, action, pending] = useActionState(requestSeat, initial)
  const values = state.status === 'error' ? state.values : {}
  const [course, setCourse] = useState<SeatCourse | null>(
    courses.find((c) => String(c.id) === values.course) ?? preset,
  )
  const [type, setType] = useState<BatchType | null>(null)
  const step = !course ? 1 : !type ? 2 : 3
  const form = useRef<HTMLFormElement>(null)
  const done = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useFocusOnError(form, state)
  useEffect(() => {
    if (state.status === 'success') done.current?.focus()
  }, [state.status])
  // Each new step's question takes focus, so keyboard and screen-reader users follow along.
  useEffect(() => {
    heading.current?.focus()
  }, [step])

  if (state.status === 'success')
    return (
      <div
        ref={done}
        role="status"
        tabIndex={-1}
        className="flex flex-col gap-3 rounded-2xl bg-success-wash p-6 text-ink"
      >
        <p className="flex items-center gap-2 text-xl font-bold">
          <Check aria-hidden className="size-6" /> {t('successTitle')}
        </p>
        <p className="leading-[1.6]">
          {t('successBody', { phone: state.phone, course: state.course })}
        </p>
        {course && (
          <Button asChild className="self-start">
            <Link href={`${course.href}#modules`}>
              {t('successNext')} <ArrowRight aria-hidden />
            </Link>
          </Button>
        )}
      </div>
    )

  const errors = state.status === 'error' ? state.fieldErrors : {}
  const question = step === 1 ? t('courseTitle') : step === 2 ? t('typeTitle') : t('detailsTitle')

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 pr-12">
        <h2 id="seat-title" className="text-title leading-[1.15] tracking-[-0.02em]">
          {offerWas ? t('title') : t('titleNoOffer')}
        </h2>
        <p className="text-ink-soft">
          {offerWas && (
            <span className="font-semibold text-ink">{t('worth', { price: offerWas })}. </span>
          )}
          {t('lede')}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="annot text-ink-soft">{t('progress', { n: step })}</p>
        <div aria-hidden className="flex gap-1.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors duration-300',
                n <= step ? 'bg-ink' : 'bg-ink/12',
              )}
            />
          ))}
        </div>
      </div>

      <h3
        ref={heading}
        tabIndex={-1}
        className="text-lg font-semibold outline-none focus-visible:outline-2"
      >
        {question}
      </h3>

      {step === 1 && (
        <ul className="seat-step grid gap-3">
          {courses.map((c) => (
            <li key={c.id} data-tone={c.tone}>
              <button
                type="button"
                onClick={() => setCourse(c)}
                className="lift flex w-full items-center gap-4 rounded-[1.25rem] border border-rule bg-paper p-4 text-left hover:border-ink"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-tone text-tone-ink">
                  <ArtIcon art={c.art} />
                </span>
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{c.title}</span>
                  {c.tagline && <span className="text-sm text-ink-soft">{c.tagline}</span>}
                </span>
                <ArrowRight aria-hidden className="size-5 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {step === 2 && course && (
        <div className="seat-step flex flex-col gap-3">
          <ul className="grid gap-3 sm:grid-cols-3">
            {batchTypes.map((b) => (
              <li key={b}>
                <button
                  type="button"
                  onClick={() => setType(b)}
                  className="lift flex min-h-16 w-full items-center justify-center rounded-[1.25rem] border border-rule bg-paper p-4 font-semibold hover:border-ink"
                >
                  {tl(`batchType.${b}`)}
                </button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            onClick={() => setCourse(null)}
            className="self-start"
          >
            <ArrowLeft aria-hidden /> {t('back')}
          </Button>
        </div>
      )}

      {step === 3 && course && type && (
        <form
          ref={form}
          action={action}
          noValidate
          className="seat-step relative flex flex-col gap-4 [&_[id$=-error]:empty]:hidden"
        >
          <p
            data-tone={course.tone}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[1rem] bg-tone-wash px-4 py-3 font-semibold text-tone-deep"
          >
            {t('picked', { course: course.title, type: tl(`batchType.${type}`) })}
            <button
              type="button"
              onClick={() => setType(null)}
              className="text-sm underline underline-offset-4"
            >
              {t('change')}
            </button>
          </p>
          <FormAlert message={state.status === 'error' ? state.formError : undefined} />
          {errors.course && <FormAlert message={errors.course} />}
          <Honeypot />
          <TimezoneInput />
          <input type="hidden" name="course" value={course.id} />
          <input type="hidden" name="batchType" value={type} />
          <input type="hidden" name="sourcePage" value={sourcePage} />
          <div className="grid gap-3.5 sm:grid-cols-2 [&_input]:bg-paper [&_label]:text-sm [&_label]:font-semibold">
            <TextField
              idPrefix="seat"
              name="name"
              label={tf('fullName')}
              autoComplete="name"
              required
              maxLength={120}
              defaultValue={values.name}
              error={errors.name}
            />
            <TextField
              idPrefix="seat"
              name="phone"
              type="tel"
              label={tf('phone')}
              autoComplete="tel"
              required
              defaultValue={values.phone}
              error={errors.phone}
            />
            <div className="sm:col-span-2">
              <TextField
                idPrefix="seat"
                name="email"
                type="email"
                label={tf('emailOptional')}
                autoComplete="email"
                defaultValue={values.email}
                error={errors.email}
              />
            </div>
          </div>
          <ConsentField
            idPrefix="seat"
            defaultChecked={values.consent === 'on'}
            error={errors.consent}
            label={tf.rich('consent', { link: privacyLink })}
          />
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="bg-yellow text-black hover:bg-yellow/90 sm:self-start"
          >
            {pending ? t('sending') : offerWas ? t('submit') : t('submitNoOffer')}
            {!pending && <ArrowRight aria-hidden />}
          </Button>
        </form>
      )}
    </div>
  )
}
