'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

import { ActionField, ActionForm, ActionPanel, ActionValue } from './action-form'
import { approveRefundAdmin, refundContextAdmin, rejectRefundAdmin } from './actions'

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)

/** Approve or reject a refund request, from the refund's sidebar. */
export function RefundActions() {
  const { id } = useDocumentInfo()
  const [context, setContext] = useState<Awaited<ReturnType<typeof refundContextAdmin>>>(null)
  useEffect(() => {
    if (!id) return
    let live = true
    refundContextAdmin(Number(id)).then((c) => live && setContext(c))
    return () => {
      live = false
    }
  }, [id])
  if (!id || !context || context.status !== 'requested') return null
  const refundId = Number(id)

  return (
    <ActionPanel>
      <ActionForm
        title="Approve and pay back"
        description={`Requested ${rupees(context.amountPaise)}; up to ${rupees(context.refundablePaise)} can be refunded. The enrollment is withdrawn and its seat freed.`}
        action={approveRefundAdmin}
        submitLabel="Approve refund"
      >
        <ActionValue name="refundId" value={refundId} />
        <ActionField
          label="Amount (₹)"
          name="amountRupees"
          type="number"
          defaultValue={String(context.amountPaise / 100)}
          required
        />
        <ActionField
          label="How"
          name="method"
          type="select"
          defaultValue={context.gateway ? 'gateway' : 'offline'}
          options={[
            ...(context.gateway
              ? [{ value: 'gateway', label: 'Back through the payment gateway' }]
              : []),
            { value: 'offline', label: 'I paid it back offline' },
          ]}
        />
        <ActionField
          label="Offline reference"
          name="reference"
          hint="Needed when you paid it back yourself (bank or UPI reference)."
        />
        <ActionField label="Note (optional)" name="note" type="textarea" />
      </ActionForm>
      <ActionForm
        title="Reject"
        description="The learner keeps their seat and is emailed your reason."
        action={rejectRefundAdmin}
        submitLabel="Reject refund"
        danger
      >
        <ActionValue name="refundId" value={refundId} />
        <ActionField label="Reason (sent to the learner)" name="note" type="textarea" required />
      </ActionForm>
    </ActionPanel>
  )
}
