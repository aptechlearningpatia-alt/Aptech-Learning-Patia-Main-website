'use client'

import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { CareerCallForm } from '@/components/forms/inquiry-form'
import { whatsappHref } from '@/lib/contact'

/** A programme as the advisor dialog needs it: to name it and to know which page is about it. */
export type ContactProgramme = { id: number; title: string; shortName: string; href: string }

type SiteContact = {
  /** The WhatsApp number from Site settings, if any (never made up). */
  whatsappNumber: string | null
  /** The WhatsApp community invite from Site settings, if any. */
  communityUrl: string | null
  /** The programme whose page is on show, if any. */
  programme: ContactProgramme | null
  /** A wa.me link with a message that says where the visitor was; null without a number. */
  whatsappLink: (question?: string) => string | null
  /** Opens the free career-call request on the current page; focus returns to `opener` afterwards. */
  openAdvisor: (opener?: HTMLElement | null) => void
}

const SiteContactContext = createContext<SiteContact | null>(null)

/** The site's contact details and the in-page advisor dialog. Only inside `SiteContactProvider`. */
export function useSiteContact(): SiteContact {
  const value = useContext(SiteContactContext)
  if (!value) throw new Error('useSiteContact() must be used inside <SiteContactProvider>')
  return value
}

/** Whether a link is a "Request a call back" link (CALLBACK_PATH, D133). */
function isCallbackLink(anchor: HTMLAnchorElement): boolean {
  if (anchor.target && anchor.target !== '_self') return false
  const url = new URL(anchor.href, window.location.href)
  return (
    url.origin === window.location.origin &&
    url.pathname === '/contact' &&
    url.searchParams.get('type') === 'callback'
  )
}

/**
 * Contact details for the whole site (D102) and "Request a call back" as a
 * dialog (D133), so asking for a call never takes a visitor away from the
 * page they are reading. Every call-back link (CALLBACK_PATH) opens the
 * dialog instead, on every page; without JavaScript those links lead to the
 * contact page's call-back form. On a
 * programme page the dialog picks that programme. The dialog is modal, closes
 * with Escape, its close button or a click on the backdrop, and gives focus
 * back to what opened it.
 */
export function SiteContactProvider({
  whatsappNumber,
  communityUrl,
  programmes,
  children,
}: {
  whatsappNumber: string | null
  communityUrl: string | null
  programmes: ContactProgramme[]
  children: ReactNode
}) {
  const t = useTranslations('advisorDialog')
  const tw = useTranslations('whatsapp')
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  /** Bumped on every opening, so the form starts fresh each time. */
  const [opened, setOpened] = useState(0)

  const programme = useMemo(
    () => programmes.find((p) => p.href === pathname.replace(/\/+$/, '')) ?? null,
    [programmes, pathname],
  )

  const openAdvisor = useCallback((from?: HTMLElement | null) => {
    opener.current = from ?? (document.activeElement as HTMLElement | null)
    setOpened((n) => n + 1)
  }, [])

  useEffect(() => {
    const el = dialog.current
    if (!el || !opened || el.open) return
    el.showModal()
    el.querySelector<HTMLInputElement>('input[name="name"]')?.focus()
  }, [opened])

  // Capture phase: before Next's <Link> handles the click (it skips a prevented one).
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.('a[href]')
      if (!(anchor instanceof HTMLAnchorElement) || !isCallbackLink(anchor)) return
      event.preventDefault()
      openAdvisor(anchor)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [openAdvisor])

  const whatsappLink = useCallback(
    (question?: string) => {
      if (!whatsappNumber) return null
      const where = programme
        ? tw('prefillProgramme', { programme: programme.title })
        : tw('prefill')
      return whatsappHref(
        whatsappNumber,
        question ? tw('prefillQuestion', { where, question }) : where,
      )
    },
    [whatsappNumber, programme, tw],
  )

  const value = useMemo<SiteContact>(
    () => ({ whatsappNumber, communityUrl, programme, whatsappLink, openAdvisor }),
    [whatsappNumber, communityUrl, programme, whatsappLink, openAdvisor],
  )
  const close = () => dialog.current?.close()

  return (
    <SiteContactContext value={value}>
      {children}
      <dialog
        ref={dialog}
        data-scroll-lock
        aria-labelledby="advisor-career-call-title"
        onClose={() => {
          const back = opener.current
          if (back?.isConnected) back.focus()
        }}
        // A click on the backdrop lands on the dialog itself (its content has its own box).
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
        className="advisor-dialog m-auto mt-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[34rem] overflow-y-auto rounded-[1.75rem] border border-rule bg-paper-raised text-ink shadow-lift backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:mt-[5rem] sm:max-h-[calc(100dvh-7rem)]"
      >
        {opened > 0 && (
          <div className="relative flex flex-col gap-4 p-6 sm:p-8">
            <button
              type="button"
              onClick={close}
              aria-label={t('close')}
              className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition-colors duration-150 hover:border-ink"
            >
              <X aria-hidden className="size-5" />
            </button>
            <CareerCallForm
              key={opened}
              idPrefix="advisor"
              sourcePage={pathname}
              defaultCourse={programme?.id}
              programmes={programmes.map((p) => ({ id: p.id, title: p.title }))}
            />
          </div>
        )}
      </dialog>
    </SiteContactContext>
  )
}
