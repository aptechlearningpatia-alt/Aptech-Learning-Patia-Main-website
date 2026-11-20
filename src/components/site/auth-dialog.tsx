'use client'

import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { startTransition, useCallback, useEffect, useRef, useState } from 'react'

import { LoginForm, RegisterForm } from '@/components/forms/auth-forms'
import { FormAlert } from '@/components/forms/fields'
import { cn } from '@/lib/utils'

import { AUTH_PARAM } from './contact-links'

type Mode = 'login' | 'register'
type Opened = { mode: Mode; next: string; error: string | null; n: number }

/** A same-site path, or '' (the role's home); the server checks it again (safeNext). */
const samePath = (next: string | null) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : ''

/** The mode a link opens, when it is a log in or sign up link on this site. */
function authLink(anchor: HTMLAnchorElement): { mode: Mode; next: string } | null {
  if (anchor.target && anchor.target !== '_self') return null
  const url = new URL(anchor.href, window.location.href)
  if (url.origin !== window.location.origin) return null
  const mode =
    url.pathname === '/login' ? 'login' : url.pathname === '/register' ? 'register' : null
  return mode ? { mode, next: samePath(url.searchParams.get('next')) } : null
}

/**
 * Log in and sign up as one dialog on every page (M37), like "Talk to
 * Advisor": no separate pages. Every link to /login or /register opens it in
 * place, with the tab it names; the two addresses themselves redirect to
 * `?auth=login|register` (with `next` and a Google `error`), which opens it
 * too, so emails, "sign in to continue" redirects and Google's way back keep
 * working. Modal; closes with Escape, its close button or the backdrop, and
 * after signing in (the page changes or the visitor is signed in).
 */
export function AuthDialog({
  signedIn,
  googleOn,
  programmes,
  policies,
}: {
  signedIn: boolean
  googleOn: boolean
  programmes: { id: number; title: string }[]
  policies: { terms: boolean; privacy: boolean }
}) {
  const t = useTranslations('auth')
  const tc = useTranslations('advisorDialog')
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)

  const open = useCallback(
    (mode: Mode, next: string, error: string | null, from: HTMLElement | null) => {
      opener.current = from
      setOpened((prev) => ({ mode, next, error, n: (prev?.n ?? 0) + 1 }))
    },
    [],
  )

  useEffect(() => {
    const el = dialog.current
    if (!el || !opened || el.open) return
    el.showModal()
    el.querySelector<HTMLInputElement>('input:not([type="hidden"]):not([tabindex="-1"])')?.focus()
  }, [opened])

  // A new page: open from ?auth= (a redirect from /login or /register), else close.
  useEffect(() => {
    const url = new URL(window.location.href)
    const mode = url.searchParams.get(AUTH_PARAM)
    if (mode === 'login' || mode === 'register') {
      const next = samePath(url.searchParams.get('next'))
      const error = url.searchParams.get('error')
      startTransition(() => open(mode, next, error, null))
      for (const key of [AUTH_PARAM, 'next', 'error']) url.searchParams.delete(key)
      window.history.replaceState(window.history.state, '', url)
    } else {
      dialog.current?.close()
    }
  }, [pathname, open])

  // Signed in (or out): the dialog has done its job.
  useEffect(() => {
    if (signedIn) dialog.current?.close()
  }, [signedIn])

  // Capture phase: before Next's <Link> handles the click (it skips a prevented one).
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = (event.target as Element | null)?.closest?.('a[href]')
      if (!(anchor instanceof HTMLAnchorElement)) return
      const link = authLink(anchor)
      if (!link) return
      event.preventDefault()
      // Switching tabs inside the dialog keeps the original opener for focus.
      const inside = dialog.current?.contains(anchor)
      open(link.mode, link.next, null, inside ? opener.current : anchor)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [open])

  const close = () => dialog.current?.close()
  const googleHref = (next: string) =>
    googleOn ? (next ? `/auth/google?next=${encodeURIComponent(next)}` : '/auth/google') : null

  return (
    <dialog
      ref={dialog}
      data-scroll-lock
      aria-labelledby="auth-title"
      onClose={() => {
        if (opener.current?.isConnected) opener.current.focus()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      className="advisor-dialog m-auto mt-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[30rem] overflow-y-auto rounded-[1.75rem] border border-rule bg-paper-raised text-ink shadow-lift backdrop:bg-black/60 backdrop:backdrop-blur-[3px] sm:mt-[4rem] sm:max-h-[calc(100dvh-6rem)]"
    >
      {opened && (
        <div key={opened.n} className="relative flex flex-col gap-5 p-6 sm:p-8">
          <button
            type="button"
            onClick={close}
            aria-label={tc('close')}
            className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full border border-rule bg-paper text-ink transition-colors duration-150 hover:border-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
          <div
            role="tablist"
            aria-label={t('switch.label')}
            className="flex gap-1 self-start rounded-full bg-paper p-1"
          >
            {(['login', 'register'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={opened.mode === mode}
                onClick={() => setOpened({ ...opened, mode, error: null, n: opened.n + 1 })}
                className={cn(
                  'h-10 rounded-full px-5 text-[0.9375rem] font-semibold transition-colors duration-150',
                  opened.mode === mode ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink',
                )}
              >
                {t(`switch.${mode}`)}
              </button>
            ))}
          </div>
          <h2 id="auth-title" className="text-title leading-[1.15]">
            {t(opened.mode === 'login' ? 'login.title' : 'register.title')}
          </h2>
          {opened.error && (
            <FormAlert
              message={
                opened.error === 'google-unverified'
                  ? t('errors.googleUnverified')
                  : t('errors.google')
              }
            />
          )}
          {opened.mode === 'login' ? (
            <LoginForm next={opened.next} googleHref={googleHref(opened.next)} />
          ) : (
            <RegisterForm
              next={opened.next}
              programmes={programmes}
              googleHref={googleHref(opened.next)}
              policies={policies}
              hideTitle
            />
          )}
        </div>
      )}
    </dialog>
  )
}
