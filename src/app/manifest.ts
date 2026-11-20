import type { MetadataRoute } from 'next'
import { getTranslations } from 'next-intl/server'

import { HEX } from '@/components/blueprint/palette'

import { getSiteSettings } from '@/modules/catalog/queries'

/** Web app manifest: makes the site installable; the browser chrome matches the black header. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations('meta')])
  return {
    name: settings.instituteName,
    short_name: settings.instituteName,
    description: settings.tagline ?? t('defaultDescription'),
    start_url: '/',
    display: 'standalone',
    background_color: HEX.black,
    theme_color: HEX.black,
    icons: [
      { src: '/pwa-icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
