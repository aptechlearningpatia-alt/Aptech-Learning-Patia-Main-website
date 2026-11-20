import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

/** Metadata for a page whose record doesn't exist, so the 404 still has a proper title. */
export async function notFoundMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('notFound'), robots: { index: false } }
}
