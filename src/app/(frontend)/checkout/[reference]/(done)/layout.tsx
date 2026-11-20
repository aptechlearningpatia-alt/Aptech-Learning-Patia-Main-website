import type { ReactNode } from 'react'

import { EnrolFrame } from '@/components/enrol/header'

/**
 * The done step's frame: the slim enrolment header and the page's <main>, as
 * on the other enrol steps (the cancel page beside it keeps the site's frame).
 */
export default function EnrolDoneLayout({ children }: { children: ReactNode }) {
  return <EnrolFrame>{children}</EnrolFrame>
}
