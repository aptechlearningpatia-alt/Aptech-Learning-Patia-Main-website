'use client'

import { ArrowRight, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { ServiceKey } from '@/modules/content/services'

import { BookingForm } from './booking-form'

type Choice = { value: string; label: string }

const OpenContext = createContext<((service: ServiceKey, from: HTMLElement) => void) | null>(null)

/**
 * "Book a slot" for the career services as a dialog on the home page (M37):
 * there are no separate service pages, so each service card's button opens
 * the booking form here (a day, a time, the round or a resume link, contact
 * details). Modal; closes with Escape, its close button or the backdrop, and
 * gives focus back to the button that opened it.
 */
export function ServiceBooking({
  days,
  times,
  children,
}: {
  days: Choice[]
  times: Choice[]
  children: ReactNode
}) {
  const t = useTranslations('serviceBooking')
  const tc = useTranslations('advisorDialog')
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [open, setOpen] = useState<{ service: ServiceKey; n: number } | null>(null)

  useEffect(() => {
    const el = dialog.current
    if (!el || !open || el.open) return
    el.showModal()
    el.querySelector<HTMLInputElement>('input[name="slotDay"]')?.focus()
  }, [open])

  const close = () => dialog.current?.close()

  return (
    <OpenContext
      value={(service, from) => {
        opener.current = from
        setOpen((prev) => ({ service, n: (prev?.n ?? 0) + 1 }))
      }}
    >
      {children}
      <dialog
        ref={dialog}
        data-scroll-lock
        aria-labelledby="book-title"
        onClose={() => {
          if (opener.current?.isConnected) opener.current.focus()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
        className="advisor-dialog m-auto mt-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[40rem] overflow-y-auto rounded-[1.75rem] border border-rule bg-paper-raised text-ink shadow-lift backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:mt-[5rem] sm:max-h-[calc(100dvh-7rem)]"
      >
        {open && (
          <div key={open.n} className="relative flex flex-col gap-5 p-6 sm:p-8">
            <button
              type="button"
              onClick={close}
              aria-label={tc('close')}
              className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition-colors duration-150 hover:border-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
            <h2 id="book-title" className="pr-12 text-title leading-[1.15]">
              {t(`dialogTitle.${open.service}`)}
            </h2>
            <BookingForm service={open.service} days={days} times={times} />
          </div>
        )}
      </dialog>
    </OpenContext>
  )
}

/** A service card's "Book a slot": opens the booking dialog for that service. */
export function BookSlotButton({
  service,
  children,
}: {
  service: ServiceKey
  children: ReactNode
}) {
  const open = useContext(OpenContext)
  return (
    <Button type="button" onClick={(event) => open?.(service, event.currentTarget)}>
      {children} <ArrowRight aria-hidden />
    </Button>
  )
}
