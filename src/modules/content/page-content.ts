/*
 * Page content (D141): the home and About words staff edit in the admin.
 * Pure helpers only; the query lives in `queries.ts`.
 */

/** What a career service card's button does: book a resume or mock-interview slot, or open "Talk to Advisor". */
export const SERVICE_ACTIONS = ['book_resume', 'book_mock', 'advisor'] as const
export type ServiceAction = (typeof SERVICE_ACTIONS)[number]

/** Admin labels for the card actions. */
export const SERVICE_ACTION_LABELS: Record<ServiceAction, string> = {
  book_resume: 'Book a resume-building slot',
  book_mock: 'Book a mock-interview slot',
  advisor: 'Open "Talk to Advisor"',
}

/** The bookable service a card's action opens, or null for "Talk to Advisor". */
export function serviceBooking(action: ServiceAction): 'resume' | 'mock' | null {
  return action === 'book_resume' ? 'resume' : action === 'book_mock' ? 'mock' : null
}

/** Line drawings a service card can show. */
export const SERVICE_ICON_KEYS = [
  'resume',
  'mock',
  'counselling',
  'path',
  'people',
  'star',
] as const
export type ServiceIcon = (typeof SERVICE_ICON_KEYS)[number]

/** A piece of a title: plain, or marked with *stars* to show in the accent colour. */
export type TitlePart = { text: string; mark: boolean }

/** Splits "Get *job-ready* in" into plain and marked parts. Unpaired stars stay as text. */
export function titleParts(text: string): TitlePart[] {
  const parts: TitlePart[] = []
  const re = /\*([^*]+)\*/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), mark: false })
    parts.push({ text: m[1]!, mark: true })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), mark: false })
  return parts
}

/** A staff-written text, or null when it is empty (so the page shows its built-in text). */
export function written(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/** Replaces `{name}` placeholders with values; unknown placeholders stay as written. */
export function fillTokens(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? String(values[key]) : whole,
  )
}

/** Whether a staff-entered link is safe to show: a path on this site ("/…", not "//…") or an https address. */
export function isSiteLink(value: string): boolean {
  const v = value.trim()
  return (v.startsWith('/') && !v.startsWith('//')) || /^https:\/\/[^\s]+$/i.test(v)
}

/** A staff-entered menu link, or the built-in ones when staff entered none. */
export function siteLinks<T>(
  links: readonly { label: string; url: string }[] | null | undefined,
  fallback: T[],
): ({ href: string; label: string } | T)[] {
  const own = (links ?? []).filter((link) => isSiteLink(link.url))
  return own.length ? own.map((link) => ({ href: link.url.trim(), label: link.label })) : fallback
}

/** An old address's key for matching: lower case, no trailing slash, no query. */
export function addressKey(path: string): string {
  const bare = path.trim().split(/[?#]/)[0]!.toLowerCase()
  return bare.length > 1 ? bare.replace(/\/+$/, '') : bare
}

/**
 * Where an old address leads (Site settings → Old addresses): its course's
 * page while that course is a published programme (`courseHref` gives null
 * otherwise, then /programmes), else its typed page; null when the address
 * isn't listed.
 */
export function redirectFor(
  path: string,
  redirects: readonly {
    from: string
    course?: number | { id: number } | null
    to?: string | null
  }[],
  courseHref: (id: number) => string | null,
): string | null {
  const key = addressKey(path)
  const row = redirects.find((r) => addressKey(r.from) === key)
  if (!row) return null
  const courseId = typeof row.course === 'object' ? row.course?.id : row.course
  if (courseId) return courseHref(courseId) ?? '/programmes'
  const to = row.to?.trim()
  return to && isSiteLink(to) && addressKey(to) !== key ? to : null
}
