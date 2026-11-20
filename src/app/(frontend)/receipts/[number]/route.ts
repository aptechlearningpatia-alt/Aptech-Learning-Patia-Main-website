import config from '@payload-config'
import { getLocale } from 'next-intl/server'
import { getPayload } from 'payload'

import { sessionHeaders } from '@/modules/accounts/current-user'
import { receiptForViewer, renderReceipt } from '@/modules/payments/receipt'
import type { User } from '@/payload-types'

/**
 * A payment receipt as PDF. Only the learner who paid (and staff) can open it;
 * anyone else gets the same 404 as for a receipt that doesn't exist.
 */
export async function GET(request: Request, { params }: RouteContext<'/receipts/[number]'>) {
  const { number } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) {
    const next = encodeURIComponent(`/receipts/${number}`)
    return Response.redirect(new URL(`/login?next=${next}`, request.url), 303)
  }

  const data = await receiptForViewer(payload, user as User, number)
  if (!data) return new Response(null, { status: 404 })

  const pdf = await renderReceipt(data, await getLocale())
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${data.receiptNumber}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
