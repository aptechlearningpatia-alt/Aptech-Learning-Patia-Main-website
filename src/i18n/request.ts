import { getRequestConfig } from 'next-intl/server'

import { defaultLocale } from './config'
import { catalogs } from './messages'

/** Per-request i18n config for next-intl. A single locale for now; add detection when Hindi lands. */
export default getRequestConfig(async () => ({
  locale: defaultLocale,
  messages: catalogs[defaultLocale],
  timeZone: 'Asia/Kolkata',
}))
