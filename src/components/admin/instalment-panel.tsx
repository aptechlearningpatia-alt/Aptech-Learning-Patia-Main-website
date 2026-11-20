'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { type CSSProperties, Fragment, useCallback, useEffect, useState } from 'react'

import {
  ActionField,
  ActionForm,
  ActionPanel,
  ActionValue,
  OfflinePaymentFields,
  todayInIndia,
} from './action-form'
import {
  type AdminActionResult,
  instalmentsAdmin,
  moveDueDateAdmin,
  recordOfflineInstalmentAdmin,
} from './actions'

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  )

const STATUS = {
  scheduled: 'Not paid yet',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'No longer due',
} as const

const BALANCE: Record<string, string> = {
  on_track: 'On track',
  overdue: 'Overdue — recordings and notes are paused until it’s paid (live classes stay open)',
  paid_off: 'Paid off',
}

const cell: CSSProperties = {
  padding: '6px 10px',
  borderBottom: '1px solid var(--theme-elevation-150)',
  textAlign: 'left',
}

type Schedule = Awaited<ReturnType<typeof instalmentsAdmin>>

/**
 * An enrollment's instalments (M26, D91): the schedule, and for the next
 * unpaid one "Record an offline instalment" and "Move the due date". Both go
 * through modules/payments/offline.ts (audited; the learner is emailed).
 */
export function InstalmentPanel() {
  const { id } = useDocumentInfo()
  const [schedule, setSchedule] = useState<Schedule>(null)
  // Bumped on every reload so the forms remount with fresh defaults.
  const [version, setVersion] = useState(0)
  const load = useCallback(() => {
    if (id)
      instalmentsAdmin(Number(id)).then((next) => {
        setSchedule(next)
        setVersion((v) => v + 1)
      })
  }, [id])
  useEffect(load, [load])
  if (!id || !schedule) return null

  const after =
    (action: (form: FormData) => Promise<AdminActionResult>) => async (form: FormData) => {
      const result = await action(form)
      if (result.ok) load()
      return result
    }
  const collecting = ['confirmed', 'completed'].includes(schedule.enrollmentStatus)
  const next = schedule.rows.find((row) => row.status === 'scheduled' || row.status === 'overdue')

  return (
    <div style={{ margin: '24px 0' }}>
      <h3 style={{ margin: '0 0 8px' }}>Instalments</h3>
      {schedule.balanceStatus && (
        <p style={{ margin: '0 0 12px' }}>
          <strong>Balance:</strong> {BALANCE[schedule.balanceStatus] ?? schedule.balanceStatus}
        </p>
      )}
      <table style={{ borderCollapse: 'collapse', width: '100%', marginBottom: '16px' }}>
        <caption style={{ textAlign: 'left', marginBottom: '6px' }}>
          Instalment schedule (due dates in India time)
        </caption>
        <thead>
          <tr>
            <th scope="col" style={cell}>
              #
            </th>
            <th scope="col" style={cell}>
              Amount
            </th>
            <th scope="col" style={cell}>
              Due on
            </th>
            <th scope="col" style={cell}>
              Status
            </th>
            <th scope="col" style={cell}>
              Receipt
            </th>
          </tr>
        </thead>
        <tbody>
          {schedule.rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" style={cell}>
                {row.number}
              </th>
              <td style={cell}>{rupees(row.amountPaise)}</td>
              <td style={cell}>{day(row.dueOn)}</td>
              <td style={cell}>{STATUS[row.status]}</td>
              <td style={cell}>{row.receiptNumber ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* The panel keeps the success message; the forms remount with fresh defaults after each change. */}
      <ActionPanel>
        {collecting && next && (
          <Fragment key={version}>
            {(next.number > 1 || schedule.feeLater) && (
              <ActionForm
                title={`Record instalment ${next.number} paid at the office`}
                description={`Records ${rupees(next.amountPaise)} as its own payment with its own receipt, emails it to the learner${next.status === 'overdue' ? ' and lifts the overdue pause' : ''}.`}
                action={after(recordOfflineInstalmentAdmin)}
                submitLabel={`Record instalment ${next.number}`}
              >
                <ActionValue name="instalmentId" value={next.id} />
                <OfflinePaymentFields />
              </ActionForm>
            )}
            <ActionForm
              title={`Move the due date of instalment ${next.number}`}
              description={`Now due on ${day(next.dueOn)}. Reminders start again for the new date and the learner is emailed it.`}
              action={after(moveDueDateAdmin)}
              submitLabel="Move due date"
            >
              <ActionValue name="instalmentId" value={next.id} />
              <ActionField
                label="New due date"
                name="dueOn"
                type="date"
                defaultValue={next.dueOn < todayInIndia() ? todayInIndia() : next.dueOn}
                required
              />
              <ActionField
                label="Why (kept in the audit log)"
                name="note"
                type="textarea"
                required
              />
            </ActionForm>
          </Fragment>
        )}
      </ActionPanel>
    </div>
  )
}
