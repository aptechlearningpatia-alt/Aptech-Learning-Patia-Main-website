import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { formatIndianMobile, whatsappHref } from '@/lib/contact'
import { siteLinks } from '@/modules/content/page-content'
import { FINDER_PATH } from '@/modules/catalog/programmes'
import { listProgrammes } from '@/modules/catalog/queries'
import { listPolicies } from '@/modules/content/queries'
import type { SiteSetting } from '@/payload-types'

import { BrandLogo } from './brand-logo'

const LINK = 'text-ink/80 transition-[color] duration-150 hover:text-ink hover:underline'

/**
 * The one footer of every public page (M37): the brand and its promise, the
 * programmes, the rest of the site, how to reach the institute (whatever Site
 * settings holds: phone, WhatsApp, email, address, hours, social profiles),
 * then the copyright and the policies (each shown only while its page is
 * published). The bottom is left clear for the
 * floating button and the phone bar.
 */
export async function SiteFooter({ settings }: { settings: SiteSetting }) {
  const [t, programmes, policies] = await Promise.all([
    getTranslations('footer'),
    listProgrammes(),
    listPolicies(),
  ])
  const name = settings.instituteName
  // Every published policy page (Content → Pages, kind "policy"), D141.
  const policyLinks = policies.flatMap((page) =>
    page.slug ? [{ href: `/${page.slug}`, label: page.title }] : [],
  )
  const slogan = settings.footerSlogan?.trim()
  const explore = siteLinks(settings.footerLinks, [
    { href: '/programmes', label: t('allProgrammes') },
    { href: FINDER_PATH, label: t('finder') },
    { href: '/#services', label: t('careerServices') },
    { href: '/resources', label: t('resources') },
    { href: '/about', label: t('about', { name }) },
  ])

  return (
    <footer className="on-black mt-28 border-t border-rule">
      <div className="container-page flex flex-wrap justify-between gap-8 pt-16 pb-8">
        <div className="flex flex-[1_1_18.75rem] flex-col gap-3.5">
          <p className="flex items-center gap-2.5 font-display text-[1.4375rem] leading-none font-bold tracking-[-0.02em]">
            <BrandLogo logo={settings.logo} name={name} />
          </p>
          <p className="font-display text-[1.625rem] leading-[1.1] font-bold tracking-[-0.02em]">
            {slogan ? (
              <>
                {slogan}
                {settings.footerSloganLine?.trim() && (
                  <span className="block">{settings.footerSloganLine.trim()}</span>
                )}
              </>
            ) : (
              t.rich('slogan', { line: (chunks) => <span className="block">{chunks}</span> })
            )}
          </p>
        </div>
        {programmes.length > 0 && (
          <FooterLinks
            id="footer-programmes"
            title={t('programmes')}
            links={programmes.map((programme) => ({
              href: programme.href,
              label: programme.title,
            }))}
          />
        )}
        <FooterLinks id="footer-explore" title={t('explore')} links={explore} />
        <FooterContact settings={settings} />
      </div>
      <div className="container-page flex flex-wrap items-baseline justify-between gap-3 border-t border-rule pt-[1.125rem] pb-44 text-[0.8125rem] text-ink/80">
        <p>{t('copyright', { name })}</p>
        {policyLinks.length > 0 && (
          <nav aria-label={t('policies')}>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {policyLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="underline hover:text-ink">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  )
}

/** One column of footer links under its small yellow label. */
function FooterLinks({
  id,
  title,
  links,
}: {
  id: string
  title: string
  links: { href: string; label: string }[]
}) {
  return (
    <nav aria-labelledby={id} className="flex flex-[1_1_12.5rem] flex-col gap-2.5 text-[0.9375rem]">
      <h2 id={id} className="annot text-yellow">
        {title}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {links.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className={LINK}>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Only web addresses become links: the field is free text typed by staff. */
function isWebLink(url: string): boolean {
  return /^https:\/\//i.test(url.trim())
}

/**
 * How to reach the institute, from Site settings: nothing is made up, and the
 * column is left out while every detail is empty.
 */
async function FooterContact({ settings }: { settings: SiteSetting }) {
  const t = await getTranslations('footer')
  const phone = settings.contactPhone?.trim()
  const whatsapp = settings.whatsappNumber?.trim()
  const email = settings.contactEmail?.trim()
  const address = settings.address?.trim()
  const hours = settings.supportHours?.trim()
  const social = (settings.socialLinks ?? []).filter((link) => isWebLink(link.url))
  if (!phone && !whatsapp && !email && !address && !hours && social.length === 0) return null

  return (
    <section
      aria-labelledby="footer-contact"
      className="flex flex-[1_1_15rem] flex-col gap-2.5 text-[0.9375rem]"
    >
      <h2 id="footer-contact" className="annot text-yellow">
        {t('contact')}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {phone && (
          <li>
            <a href={`tel:${phone}`} className={LINK}>
              {formatIndianMobile(phone)}
            </a>
          </li>
        )}
        {whatsapp && (
          <li>
            <a href={whatsappHref(whatsapp)} target="_blank" rel="noopener" className={LINK}>
              {t('whatsapp')}
            </a>
          </li>
        )}
        {email && (
          <li>
            <a href={`mailto:${email}`} className={`${LINK} break-all`}>
              {email}
            </a>
          </li>
        )}
      </ul>
      {address && (
        <address className="max-w-[22rem] whitespace-pre-line text-ink/80 not-italic">
          {address}
        </address>
      )}
      {hours && <p className="text-ink/80">{hours}</p>}
      {social.length > 0 && (
        <ul aria-label={t('social')} className="flex flex-wrap gap-x-5 gap-y-2 pt-1.5">
          {social.map((link) => (
            <li key={link.url}>
              <a href={link.url.trim()} target="_blank" rel="noopener" className={LINK}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
