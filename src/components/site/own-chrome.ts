import { PROFILE_PATH } from '@/modules/accounts/profile-rules'

import type { OwnChrome } from './site-chrome'

/**
 * The account pages, which stand alone like the "Sign up / Log in" board:
 * their own brand panel instead of the site's header, footer and floating
 * buttons (D72). Keep it equal to the folders under app/(frontend)/(auth).
 */
export const ACCOUNT_PAGES = [
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/welcome',
] as const

/**
 * The enrolment steps (M25, "Enrol & pay" board): plan, details, payment and
 * done. They bring their own slim header (EnrolFrame, via the enrol layout and
 * the done page's layout, which also keep it on their 404s) and no footer or
 * floating buttons. The done page's cancel page keeps the site's frame.
 */
export const ENROL_PAGES = [
  '/enrol/*',
  '/enrol/*/details',
  '/enrol/*/payment',
  '/checkout/*',
] as const

/**
 * The learner pages (M27, Dashboard board): /dashboard, an enrolment's page, a
 * practice unit's page and a recorded lesson's page (M29) bring their own frame (LearnerShell: sidebar or top
 * bar + menu, their own <main>) instead of the site's header, footer and
 * floating buttons. Their 404s render inside the shell too (dashboard
 * not-found); an unknown deeper address keeps the site's frame.
 */
export const LEARNER_PAGES = [
  '/dashboard',
  '/dashboard/*',
  '/dashboard/*/practice/*',
  '/dashboard/lessons/*',
] as const

/**
 * Help & support (M33 part 2): the list, a new request and one request. For
 * students they sit in the learner frame like the profile (LearnerShell via
 * SupportFrame); other roles keep the site's frame there.
 */
export const SUPPORT_PAGES = ['/support', '/support/new', '/support/*'] as const

/**
 * The pages that bring their own parts of the site's frame. Every public
 * page — home, programmes, resources, about — uses the site's one header,
 * footer and floating button (M37). The account pages (M24) bring their own
 * brand panel and <main>; the enrolment steps their slim header and nothing
 * else (M25); the learner pages their sidebar frame (M27), and so do a
 * student's profile (M28) and help pages (M33; other roles keep the site's
 * frame there).
 */
export function ownChromeRoutes({
  student = false,
}: {
  /** The visitor is a student: their profile (/account) and help pages sit in the learner frame too. */
  student?: boolean
}): OwnChrome[] {
  return [
    ...ACCOUNT_PAGES.map((path) => ({
      path,
      parts: ['header', 'footer', 'floating'] as const,
    })),
    ...ENROL_PAGES.map((path) => ({
      path,
      parts: ['header', 'footer', 'floating'] as const,
    })),
    ...LEARNER_PAGES.map((path) => ({
      path,
      parts: ['header', 'footer', 'floating'] as const,
    })),
    ...(student
      ? [PROFILE_PATH, ...SUPPORT_PAGES].map((path) => ({
          path,
          parts: ['header', 'footer', 'floating'] as const,
        }))
      : []),
  ]
}
