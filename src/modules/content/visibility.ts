import 'server-only'

import { getSiteSettings } from '@/modules/catalog/queries'

/**
 * Whether the Stories (/stories) and Mentors (/instructors) pages are on the
 * public site: Site settings → "Show the Stories and Mentors pages" (D137,
 * D141). While off they show "not found" and nothing links to them. Stories
 * on programme pages are unaffected.
 */
export async function peoplePagesShown(): Promise<boolean> {
  return !!(await getSiteSettings()).showPeoplePages
}
