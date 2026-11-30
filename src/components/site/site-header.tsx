import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { logoutAction } from '@/app/(frontend)/actions/auth'
import { siteLinks } from '@/modules/content/page-content'
import { Button } from '@/components/ui/button'
import type { SiteSetting, User } from '@/payload-types'

import { type AccountLink, AccountMenu } from './account-menu'
import { contactLinks } from './contact-links'
import { BrandLogo } from './brand-logo'
import { MainNav, MobileMenu, type NavItem } from './main-nav'
import { ThemeToggle } from './theme-toggle'

const current =
  '[&[aria-current]]:text-ink [&[aria-current]]:underline [&[aria-current]]:decoration-yellow'

/**
 * The header's account link: the signed-in person's own area (learning,
 * teaching or admin), or "Log in" for visitors. Shared with the programme
 * pages' own header.
 */
export function accountLink(role: User['role'] | null): {
  href: string
  label: 'learning' | 'teaching' | 'admin' | 'logIn'
} {
  if (role === 'student') return { href: '/dashboard', label: 'learning' }
  if (role === 'instructor') return { href: '/teach', label: 'teaching' }
  if (role) return { href: '/admin', label: 'admin' }
  return { href: '/login', label: 'logIn' }
}

/**
 * Site header: a black band that stays at the top of the page. The brand, the
 * site's main areas (the current one underlined), the theme switch, the
 * signed-in person's own area and account menu (or Log in) and "Reserve a
 * seat", the page's one yellow action (D132). Below desktop width the
 * areas and the account move into a menu.
 */
export async function SiteHeader({
  settings,
  user,
}: {
  /** Name, logo and header menu (Site settings, D141). */
  settings: Pick<SiteSetting, 'instituteName' | 'logo' | 'headerLinks'>
  /** The signed-in user, or null for visitors. */
  user: Pick<User, 'name' | 'email' | 'role'> | null
}) {
  const role = user?.role ?? null
  const t = await getTranslations('nav')
  const instituteName = settings.instituteName
  const nav: NavItem[] = siteLinks(settings.headerLinks, [
    { href: '/programmes', label: t('programmes') },
    { href: '/resources', label: t('resources'), also: ['/articles'] },
    { href: '/about', label: t('about') },
  ])
  const own = accountLink(role)
  const account = { href: own.href, label: t(own.label) }
  // The signed-in person's pages, for the account menu (their own area comes first).
  const accountLinks: AccountLink[] = user
    ? [
        account,
        ...(role === 'student' ? [{ href: '/support', label: t('help') }] : []),
        { href: '/account', label: t('profile') },
      ]
    : []
  const menuLink =
    'block py-2.5 font-display text-2xl font-bold tracking-[-0.02em] decoration-2 underline-offset-[0.2em]'

  return (
    <header className="on-black sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur-md">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-yellow focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        {t('skip')}
      </a>
      <div className="container-page flex h-16 items-center gap-6 lg:h-[4.75rem]">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 font-display text-[1.375rem] leading-none font-bold tracking-[-0.02em] lg:text-[1.4375rem]"
        >
          <BrandLogo logo={settings.logo} />
          {instituteName}
        </Link>

        <MainNav
          items={nav}
          label={t('main')}
          className="hidden flex-1 justify-center lg:flex"
          listClassName="flex items-center gap-1"
          linkClassName={`block rounded-full px-2.5 py-2 text-[0.9375rem] font-medium whitespace-nowrap text-ink/90 decoration-2 underline-offset-8 transition-colors duration-150 hover:text-ink xl:px-3 ${current}`}
        />

        <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
          <ThemeToggle toDark={t('toDark')} toLight={t('toLight')} />
          <div className="hidden items-center gap-2.5 lg:flex">
            <Link
              href={account.href}
              className="px-2 text-[0.9375rem] font-semibold whitespace-nowrap hover:underline"
            >
              {account.label}
            </Link>
            {user && <AccountMenu name={user.name} email={user.email} links={accountLinks} />}
          </div>
          {/* The page's one yellow action (D132): the seat dialog; without JavaScript, the programmes. */}
          <Button asChild variant="accent" className="hidden sm:inline-flex">
            <Link href="/programmes" data-seat-claim>
              {t('reserve')}
            </Link>
          </Button>

          <MobileMenu label={t('menu')} className="lg:hidden">
            <div className="container-page py-4">
              <MainNav
                items={nav}
                label={t('main')}
                listClassName="flex flex-col"
                linkClassName={`${menuLink} ${current}`}
              />
              <div className="mt-3 border-t border-rule pt-3">
                {user ? (
                  <>
                    <p className="annot text-ink-soft">{t('signedInAs', { name: user.name })}</p>
                    <ul>
                      {accountLinks.map((link) => (
                        <li key={link.href}>
                          <Link href={link.href} className={menuLink}>
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                    <form action={logoutAction}>
                      <button type="submit" className={menuLink}>
                        {t('signOut')}
                      </button>
                    </form>
                  </>
                ) : (
                  <Link href={account.href} className={menuLink}>
                    {account.label}
                  </Link>
                )}
              </div>
              <div className="mt-4 grid gap-3 pb-2 sm:grid-cols-2">
                <Button asChild variant="accent" size="lg">
                  <Link href="/programmes" data-seat-claim>
                    {t('reserve')}
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href={contactLinks.advisor()}>{t('advisor')}</Link>
                </Button>
              </div>
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  )
}
