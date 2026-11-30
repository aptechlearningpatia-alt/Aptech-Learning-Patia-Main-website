import { getTranslations } from 'next-intl/server'
import { ImageResponse } from 'next/og'

import { OgCard } from '@/components/blueprint/og'
import { getSiteSettings } from '@/modules/catalog/queries'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Career courses taught live'

/** Default social card for the site. */
export default async function Image() {
  const [settings, t] = await Promise.all([getSiteSettings(), getTranslations('home')])
  return new ImageResponse(
    <OgCard brand={settings.instituteName} title={t('hero.title')} kicker={t('hero.eyebrow')} />,
    size,
  )
}
