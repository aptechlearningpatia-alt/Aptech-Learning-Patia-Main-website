/** Cookie that keeps where an email sign-up was heading, for the confirmation page (D72). */
export const NEXT_COOKIE = 'lh_next'

/** The cookie goes only to the confirmation page; it lasts as long as the link (48 hours). */
export const NEXT_COOKIE_PATH = '/verify-email'

/** The welcome page, going on to `next` afterwards (a safe path; '' = the dashboard). */
export function welcomePath(next = ''): string {
  return next ? `/welcome?next=${encodeURIComponent(next)}` : '/welcome'
}

/** The first word of a person's name, for greetings ("Welcome to Aptech Learning, Asha."); '' when there is none. */
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? ''
}
