'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { Fragment, useCallback, useEffect, useState } from 'react'

import { ActionField, ActionForm, ActionPanel, ActionValue } from './action-form'
import { chooseFeePlanAdmin, courseFeeAdmin, setCourseFeeAdmin } from './actions'

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )

const STATUS = {
  awaiting_fee: 'Seat taken free. Set the fee after the learner’s consultation.',
  awaiting_plan: 'Fee set. Waiting for the learner to choose full or instalments.',
  awaiting_first: 'Plan chosen. Record the first payment in the Instalments panel.',
  paying: 'Paying. Record later instalments in the Instalments panel.',
} as const

type Fee = Awaited<ReturnType<typeof courseFeeAdmin>>

/**
 * "Course fee" (D115): for a seat taken free under the introductory offer.
 * Staff set the learner's fee after their consultation (and can correct it
 * until a plan is chosen), and can choose full or instalments for them.
 * Payments are then recorded in the Instalments panel. All through
 * modules/payments/fee-later.ts (audited).
 */
export function FeePanel() {
  const { id } = useDocumentInfo()
  const [fee, setFee] = useState<Fee>(null)
  const [version, setVersion] = useState(0)
  const load = useCallback(() => {
    if (id)
      courseFeeAdmin(Number(id)).then((next) => {
        setFee(next)
        setVersion((v) => v + 1)
      })
  }, [id])
  useEffect(load, [load])
  if (!id || !fee) return null

  const after =
    (action: (form: FormData) => Promise<Awaited<ReturnType<typeof setCourseFeeAdmin>>>) =>
    async (form: FormData) => {
      const result = await action(form)
      if (result.ok) load()
      return result
    }
  const canSet = fee.status === 'awaiting_fee' || fee.status === 'awaiting_plan'

  return (
    <div style={{ margin: '24px 0' }}>
      <h3 style={{ margin: '0 0 8px' }}>Course fee</h3>
      <p style={{ margin: '0 0 6px' }}>{STATUS[fee.status]}</p>
      {fee.feePaise != null && (
        <p style={{ margin: '0 0 6px' }}>
          <strong>Fee:</strong> {rupees(fee.feePaise)}
        </p>
      )}
      {fee.graceUntil && fee.status !== 'paying' && (
        <p style={{ margin: '0 0 12px' }}>
          Recordings and notes stay open until {day(fee.graceUntil)}, then pause until the first
          payment. Live classes stay open.
        </p>
      )}
      <ActionPanel>
        <Fragment key={version}>
          {canSet && (
            <ActionForm
              title={fee.feePaise == null ? 'Set the fee' : 'Correct the fee'}
              description="The fee agreed in the consultation. The learner is emailed and chooses full or instalments on their dashboard."
              action={after(setCourseFeeAdmin)}
              submitLabel="Save fee"
            >
              <ActionValue name="enrollmentId" value={fee.enrollmentId} />
              <ActionField
                label="Fee (₹)"
                name="feeRupees"
                type="number"
                step="1"
                defaultValue={fee.feePaise != null ? String(fee.feePaise / 100) : undefined}
                required
              />
            </ActionForm>
          )}
          {fee.status === 'awaiting_plan' && (
            <ActionForm
              title="Choose the plan for the learner"
              description={fee.plans
                .map(
                  (p) =>
                    `${p.plan === 'full' ? 'In full' : `${p.parts.length} instalments`}: ${p.parts
                      .map((part) => `${rupees(part.amountPaise)} on ${day(part.dueOn)}`)
                      .join(', ')}`,
                )
                .join(' · ')}
              action={after(chooseFeePlanAdmin)}
              submitLabel="Save plan"
            >
              <ActionValue name="enrollmentId" value={fee.enrollmentId} />
              <ActionField
                label="Plan"
                name="plan"
                type="select"
                options={fee.plans.map((p) => ({
                  value: p.plan,
                  label: p.plan === 'full' ? 'Pay in full' : `${p.parts.length} instalments`,
                }))}
                required
              />
            </ActionForm>
          )}
        </Fragment>
      </ActionPanel>
    </div>
  )
}
