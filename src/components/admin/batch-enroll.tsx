'use client'

import { useDocumentInfo } from '@payloadcms/ui'

import {
  ActionField,
  ActionForm,
  ActionPanel,
  ActionValue,
  OfflinePaymentFields,
} from './action-form'
import { staffEnrollAdmin } from './actions'

/** Enroll a learner who paid offline straight into this batch (they need a student account). */
export function BatchEnroll() {
  const { id } = useDocumentInfo()
  if (!id) return null
  return (
    <ActionPanel>
      <ActionForm
        title="Enroll a learner who paid offline"
        description="Takes a seat (never beyond capacity), records the payment (in instalments: the first one) and emails a receipt."
        action={staffEnrollAdmin}
        submitLabel="Enroll and record payment"
      >
        <ActionValue name="batchId" value={Number(id)} />
        <ActionField label="Learner’s email" name="studentEmail" type="email" required />
        <ActionField label="Discount code (optional)" name="discountCode" />
        <ActionField
          label="Payment plan"
          name="plan"
          type="select"
          options={[
            { value: 'full', label: 'Paid in full' },
            { value: 'instalments', label: '3 instalments (this payment is the first)' },
          ]}
          defaultValue="full"
          required
        />
        <OfflinePaymentFields />
      </ActionForm>
    </ActionPanel>
  )
}
