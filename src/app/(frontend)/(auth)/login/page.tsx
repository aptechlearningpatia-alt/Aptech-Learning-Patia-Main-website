import { redirect } from 'next/navigation'

import { AUTH_PARAM } from '@/components/site/contact-links'
import { getCurrentUser, homeFor, safeNext } from '@/modules/accounts/current-user'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * Log in is a dialog on every page (M37), not a page: this address opens it
 * on the home page, keeping `next` and a Google `error`. Signed-in visitors go on to `next`.
 */
export default async function Page({ searchParams }: PageProps<'/login'>) {
  const params = await searchParams
  const next = safeNext(first(params.next))
  const user = await getCurrentUser()
  if (user) redirect(next || homeFor(user.role))
  const query = new URLSearchParams({ [AUTH_PARAM]: 'login' })
  if (next) query.set('next', next)
  const error = first(params.error)
  if (error) query.set('error', error)
  redirect(`/?${query}`)
}
