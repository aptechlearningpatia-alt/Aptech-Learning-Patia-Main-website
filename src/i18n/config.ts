/** Languages the site can be shown in. Add a locale here and a matching messages/<locale>.json. */
export const locales = ['en'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'en'

/** BCP 47 tag used for Intl number/date formatting (Indian English: lakh grouping, "pm"). */
export const intlLocales: Record<Locale, string> = { en: 'en-IN' }
