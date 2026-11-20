/**
 * "Request a call back" (D133): every link here opens the call-back dialog on
 * the page; without JavaScript it is the contact page's call-back form.
 */
export const CALLBACK_PATH = '/contact?type=callback'

/**
 * Links into the contact form, pre-filled with the course, batch and kind of
 * request. Batch codes go in lowercase to match batch page URLs.
 */
export const contactLinks = {
  general: () => '/contact',
  course: (courseSlug: string) => `/contact?course=${courseSlug}`,
  batch: (courseSlug: string, code: string) =>
    `/contact?course=${courseSlug}&batch=${code.toLowerCase()}`,
  waitlist: (courseSlug: string, code: string) =>
    `/contact?course=${courseSlug}&batch=${code.toLowerCase()}&type=waitlist`,
  notify: (courseSlug: string, code: string) =>
    `/contact?course=${courseSlug}&batch=${code.toLowerCase()}&type=notify`,
  /** "Request a call back": opens the call-back dialog (D133). */
  advisor: () => CALLBACK_PATH,
}

/** The query /login and /register redirect to, which opens the sign-in dialog (M37): `/?auth=login&next=…`. */
export const AUTH_PARAM = 'auth'
