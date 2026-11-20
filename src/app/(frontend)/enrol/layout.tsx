import type { ReactNode } from 'react'

import { EnrolFrame } from '@/components/enrol/header'
import { OfferProvider } from '@/components/site/offer-context'
import { createFormat } from '@/i18n/format'
import { getSiteSettings } from '@/modules/catalog/queries'
import { courseOfferPrice } from '@/modules/payments/intro-offer'

/**
 * The enrolment steps' own frame ("Enrol & pay" board): the slim enrolment
 * header and the page's <main>, no site footer or floating buttons (the root
 * layout switches its own off here, ownChromeRoutes). A 404 below it keeps
 * this frame (enrol/not-found.tsx). While the introductory offer is on, every
 * step shows its one struck price instead of level fees (D112).
 */
export default async function EnrolLayout({ children }: { children: ReactNode }) {
  const price = courseOfferPrice(await getSiteSettings())
  return (
    <OfferProvider offer={price === null ? null : { was: createFormat('en').money(price * 100) }}>
      <EnrolFrame>{children}</EnrolFrame>
    </OfferProvider>
  )
}
