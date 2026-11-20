'use client'

import { createContext, type ReactNode, useContext } from 'react'

/** The introductory offer as course pages and enrolment show it: the struck price ("₹49"), or null when off. */
export type OfferDisplay = { was: string } | null

const OfferContext = createContext<OfferDisplay>(null)

/**
 * Gives the plan and enrolment components the offer (D112): while it is on
 * they show "₹49 → Free right now" instead of level fees and instalments.
 */
export function OfferProvider({ offer, children }: { offer: OfferDisplay; children: ReactNode }) {
  return <OfferContext.Provider value={offer}>{children}</OfferContext.Provider>
}

/** The offer on this page, or null. */
export function useOffer(): OfferDisplay {
  return useContext(OfferContext)
}
