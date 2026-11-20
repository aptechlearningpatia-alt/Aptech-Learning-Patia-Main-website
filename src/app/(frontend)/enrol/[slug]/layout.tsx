import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { programmeHref } from '@/modules/catalog/programmes'
import { ONLINE_ENROLMENT_OPEN } from '@/modules/enrollment/rules'

/**
 * The public enrolment steps are closed (D135): every step leads back to the
 * course's closing band, where a visitor reserves a seat and an advisor calls.
 */
export default async function EnrolStepsLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ slug: string }>
}) {
  if (!ONLINE_ENROLMENT_OPEN) redirect(`${programmeHref((await params).slug)}#plan`)
  return children
}
