/**
 * Whether the Stories (/stories) and Mentors (/instructors) pages are on the
 * public site. Hidden for now (D137): they show "not found" and nothing links
 * to them. Stories on programme pages are unaffected.
 */
export const PEOPLE_PAGES_SHOWN = false

/** Staff pages at /<slug> not shown on the site for now (M37): the refund policy, as nothing is paid online (D135). */
export const HIDDEN_PAGE_SLUGS: readonly string[] = ['refund-policy']
