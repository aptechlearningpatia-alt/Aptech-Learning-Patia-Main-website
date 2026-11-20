import en from '../../messages/en.json' with { type: 'json' }

import type { Locale } from './config'

/** All message catalogs, bundled so they work in pages, emails and background jobs alike. */
export const catalogs = { en } satisfies Record<Locale, typeof en>

export type Messages = typeof en
