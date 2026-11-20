'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

import {
  ActionField,
  ActionForm,
  ActionPanel,
  ActionValue,
  OfflinePaymentFields,
} from './action-form'
import {
  cancelUnpaidAdmin,
  recordOfflinePaymentAdmin,
  refundSuggestionAdmin,
  startRefundAdmin,
  withdrawAdmin,
} from './actions'

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)

/** Start a refund, prefilled with what the refund policy gives back today. */
function StartRefund({ enrollmentId }: { enrollmentId: number }) {
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof refundSuggestionAdmin>>>(null)
  useEffect(() => {
    let live = true
    refundSuggestionAdmin(enrollmentId).then((q) => live && setQuote(q))
    return () => {
      live = false
    }
  }, [enrollmentId])
  if (!quote) return null
  const suggested = quote.suggestedPaise ?? quote.refundablePaise
  return (
    <ActionForm
      title="Start a refund"
      description={
        quote.rule === 'review'
          ? `The refund policy leaves this to you. Up to ${rupees(quote.refundablePaise)} can be refunded.`
          : `The refund policy gives back ${rupees(suggested)} today (${quote.rule === 'full' ? 'full refund' : 'minus classes held'}).`
      }
      action={startRefundAdmin}
      submitLabel="Open refund request"
    >
      <ActionValue name="enrollmentId" value={enrollmentId} />
      <ActionField
        label="Amount (₹)"
        name="amountRupees"
        type="number"
        defaultValue={String(suggested / 100)}
        required
      />
      <ActionField label="Reason" name="reason" type="textarea" required />
    </ActionForm>
  )
}

/** Staff actions for one enrollment, shown in its sidebar according to its status. */
export function EnrollmentActions() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([fields]) => fields.status?.value as string | undefined)
  const closeReason = useFormFields(([fields]) => fields.closeReason?.value as string | undefined)
  const total = useFormFields(([fields]) => fields.totalPaise?.value as number | undefined)
  const plan = useFormFields(([fields]) => fields.paymentPlan?.value as string | undefined)
  if (!id) return null
  const enrollmentId = Number(id)
  const awaiting =
    status === 'pending_payment' || (status === 'cancelled' && closeReason === 'hold_expired')

  return (
    <ActionPanel>
      {awaiting && (
        <ActionForm
          title="Record an offline payment"
          description={`${plan === 'instalments' ? 'Records the first instalment (see Instalments below), confirms the enrollment' : `Confirms the enrollment for ${rupees(total ?? 0)}`} and emails the learner a receipt.${status === 'cancelled' ? ' The seat hold ended, so this works only if a seat is still free.' : ''}`}
          action={recordOfflinePaymentAdmin}
          submitLabel="Record payment"
        >
          <ActionValue name="enrollmentId" value={enrollmentId} />
          <OfflinePaymentFields />
        </ActionForm>
      )}
      {status === 'pending_payment' && (
        <ActionForm
          title="Cancel this enrollment"
          description="Nothing has been paid. Frees the seat and emails the learner."
          action={cancelUnpaidAdmin}
          submitLabel="Cancel enrollment"
          danger
        >
          <ActionValue name="enrollmentId" value={enrollmentId} />
        </ActionForm>
      )}
      {status === 'confirmed' && (
        <>
          <StartRefund enrollmentId={enrollmentId} />
          <ActionForm
            title="Withdraw without a refund"
            description="Frees the seat and emails the learner. Use when no money is due back."
            action={withdrawAdmin}
            submitLabel="Withdraw learner"
            danger
          >
            <ActionValue name="enrollmentId" value={enrollmentId} />
            <ActionField label="Reason" name="reason" type="textarea" required />
          </ActionForm>
        </>
      )}
    </ActionPanel>
  )
}
