'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useCallback, useEffect, useState } from 'react'

import { ActionField, ActionForm, ActionPanel, ActionValue } from './action-form'
import { careerPrepAdmin, careerPrepUpdateAdmin } from './actions'

const ITEM = {
  resume: 'Resume',
  linkedin: 'LinkedIn profile',
  portfolio: 'Portfolio',
  mock_interviews: 'Mock interviews',
} as const
const SAVE = {
  resume: 'Save resume',
  linkedin: 'Save LinkedIn profile',
  portfolio: 'Save portfolio',
  mock_interviews: 'Save mock interviews',
} as const
const STATUS = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'in_review', label: 'In review' },
  { value: 'done', label: 'Reviewed' },
]

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso))

type Prep = Awaited<ReturnType<typeof careerPrepAdmin>>

/**
 * The learner's career preparation on one of their confirmed or completed
 * enrollments: one form per item, saved through the tracker service (audited).
 * Shared by all of the learner's enrollments.
 */
export function CareerPrepPanel() {
  const { id } = useDocumentInfo()
  const [prep, setPrep] = useState<Prep>(null)
  // Bumped on every reload: ActionForm empties its fields after a success, so the forms remount with the saved values.
  const [version, setVersion] = useState(0)
  const load = useCallback(() => {
    if (id)
      careerPrepAdmin(Number(id)).then((next) => {
        setPrep(next)
        setVersion((v) => v + 1)
      })
  }, [id])
  useEffect(load, [load])
  if (!id || !prep) return null
  const after = async (form: FormData) => {
    const result = await careerPrepUpdateAdmin(form)
    if (result.ok) load()
    return result
  }

  return (
    <ActionPanel>
      <p style={{ margin: '0 0 12px' }}>
        <strong>Career preparation</strong> — {prep.learner}’s tracker, shared by all of their
        enrollments. They see each status and note on their dashboard.
      </p>
      {prep.items.map((v) => (
        <ActionForm
          key={`${v.item}:${version}`}
          title={ITEM[v.item]}
          description={
            v.changedAt
              ? `Updated by ${v.changedByName ?? 'staff'}, ${when(v.changedAt)}.`
              : 'Not updated yet.'
          }
          action={after}
          submitLabel={SAVE[v.item]}
        >
          <ActionValue name="enrollmentId" value={Number(id)} />
          <ActionValue name="item" value={v.item} />
          {v.item === 'portfolio' || v.item === 'mock_interviews' ? (
            <>
              <ActionField
                label="Done so far"
                name="count"
                type="number"
                step="1"
                defaultValue={v.count?.toString()}
                required
              />
              <ActionField
                label="Goal"
                name="goal"
                type="number"
                step="1"
                defaultValue={v.goal?.toString()}
                required
              />
            </>
          ) : (
            <ActionField
              label="Status"
              name="status"
              type="select"
              options={STATUS}
              defaultValue={v.status}
            />
          )}
          <ActionField
            label="Note for the learner (optional)"
            name="note"
            type="textarea"
            defaultValue={v.note ?? ''}
          />
        </ActionForm>
      ))}
    </ActionPanel>
  )
}
