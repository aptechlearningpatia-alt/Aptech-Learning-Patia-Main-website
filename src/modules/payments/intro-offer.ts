import type { Payload, PayloadRequest } from 'payload'

import type { SiteSetting } from '@/payload-types'

/**
 * The introductory offer (M36, D109): while it is on in Site settings, every
 * course seat costs ₹0. It works as a 100% discount under this code, so the
 * existing free-checkout path confirms the seat at once (D41) and the
 * enrolment still records the batch's normal fee.
 */
export const INTRO_OFFER_CODE = 'INTRO-OFFER'

export const introOfferRule = { code: INTRO_OFFER_CODE, type: 'percent' as const, value: 100 }

/** Whether the offer is on, read on the server for every price. */
export async function introOfferActive(payload: Payload, req?: PayloadRequest): Promise<boolean> {
  const settings = (await payload.findGlobal({
    slug: 'site-settings',
    depth: 0,
    overrideAccess: true,
    req,
  })) as SiteSetting
  return !!settings.introOffer?.active
}

/**
 * What course pages and enrolment show while the offer is on (D112): one
 * struck-through price in place of the level fees, which stay hidden.
 */
export function courseOfferPrice(settings: Pick<SiteSetting, 'introOffer'>): number | null {
  return settings.introOffer?.active ? (settings.introOffer.coursePriceRupees ?? 49) : null
}

/** Career-service prices in rupees (shown struck through while the offer is on). */
export function servicePrices(settings: Pick<SiteSetting, 'introOffer'>) {
  return {
    mockInterview: settings.introOffer?.mockInterviewRupees ?? 199,
    resumeBuilding: settings.introOffer?.resumeBuildingRupees ?? 299,
  }
}
