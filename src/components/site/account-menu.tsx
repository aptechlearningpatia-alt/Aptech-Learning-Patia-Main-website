'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'

import { logoutAction } from '@/app/(frontend)/actions/auth'
import { cn, initials } from '@/lib/utils'

export type AccountLink = { href: string; label: string }

/**
 * The signed-in person's menu in the header: who is signed in, their pages and
 * Sign out. A disclosure (a button and a list of links) that closes on Escape,
 * on a click outside it and when the page changes.
 */
export function AccountMenu({
  name,
  email,
  links,
}: {
  name: string
  email: string
  links: AccountLink[]
}) {
  const t = useTranslations('nav')
  const pathname = usePathname()
  // Open only on the page it was opened on, so moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpenOn(null)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpenOn(open ? null : pathname)}
        className={cn(
          'flex size-11 items-center justify-center rounded-full border-2 border-yellow bg-paper-sunken font-display text-base font-bold text-ink transition-colors duration-150 hover:bg-yellow hover:text-black',
          open && 'bg-yellow text-black',
        )}
      >
        {initials(name) || '?'}
        {/* The visible initials stay part of the name (for voice control), plus what the button is. */}
        <span className="sr-only"> {t('account')}</span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute top-full right-0 z-50 mt-3 w-64 rounded-xl border border-rule bg-paper-raised p-2 text-ink shadow-float"
      >
        <p className="border-b border-rule px-3 pt-1 pb-3">
          <span className="block font-bold">{name}</span>
          <span className="block truncate text-sm text-ink-soft">{email}</span>
        </p>
        <ul className="py-1">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="block rounded-md px-3 py-2 font-semibold hover:bg-paper-sunken"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <form action={logoutAction} className="border-t border-rule pt-1">
          <button
            type="submit"
            className="block w-full rounded-md px-3 py-2 text-left font-semibold hover:bg-paper-sunken"
          >
            {t('signOut')}
          </button>
        </form>
      </div>
    </div>
  )
}
