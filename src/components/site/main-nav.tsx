'use client'

import { Menu, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type ReactNode, useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

/** A main area: its page, its label and other paths that belong to it (e.g. /articles under Resources). */
export type NavItem = { href: string; label: string; also?: string[] }

const within = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`)

/** `page` for the page being shown, `true` for an area the page belongs to. */
const currentness = (pathname: string, { href, also = [] }: NavItem) =>
  pathname === href
    ? 'page'
    : pathname.startsWith(`${href}/`) || also.some((path) => within(pathname, path))
      ? 'true'
      : undefined

/** The site's main areas as a list of links; the area being shown is marked current. */
export function MainNav({
  items,
  label,
  className,
  listClassName,
  linkClassName,
}: {
  items: NavItem[]
  /** Accessible name of the navigation landmark. */
  label: string
  className?: string
  listClassName?: string
  linkClassName?: string
}) {
  const pathname = usePathname()
  return (
    <nav aria-label={label} className={className}>
      <ul className={listClassName}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={currentness(pathname, item)}
              className={linkClassName}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The phone menu: a native disclosure (works before JavaScript loads) whose
 * panel drops under the header. It closes on Escape, when the page changes
 * and when a link in it is followed (a link to a section of the same page
 * doesn't change the page).
 */
export function MobileMenu({
  label,
  className,
  children,
}: {
  /** Accessible name of the open/close button. */
  label: string
  className?: string
  children: ReactNode
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    if (menu.current) menu.current.open = false
  }, [pathname])

  return (
    <details
      ref={menu}
      className={cn('group', className)}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a') && menu.current) menu.current.open = false
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menu.current?.open) return
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }}
    >
      <summary
        aria-label={label}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full border border-ink/30 text-ink hover:border-ink [&::-webkit-details-marker]:hidden"
      >
        <Menu aria-hidden className="size-5 group-open:hidden" />
        <X aria-hidden className="hidden size-5 group-open:block" />
      </summary>
      <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-rule bg-paper shadow-float">
        {children}
      </div>
    </details>
  )
}
