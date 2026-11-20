'use client'

import { useDocumentInfo } from '@payloadcms/ui'
import { useCallback, useEffect, useState } from 'react'

import { ActionField, ActionForm, ActionPanel, ActionValue } from './action-form'
import { supportReplyAdmin, supportStatusAdmin, supportThreadAdmin } from './actions'

type Thread = NonNullable<Awaited<ReturnType<typeof supportThreadAdmin>>>

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso))

/** The conversation and the staff reply box, at the top of a support request. */
export function SupportPanel() {
  const { id } = useDocumentInfo()
  const [thread, setThread] = useState<Thread | null>(null)
  const load = useCallback(() => {
    if (id) supportThreadAdmin(Number(id)).then(setThread)
  }, [id])
  useEffect(load, [load])
  if (!id || !thread) return null
  const requestId = Number(id)
  const after =
    (action: (f: FormData) => ReturnType<typeof supportReplyAdmin>) => async (form: FormData) => {
      const result = await action(form)
      if (result.ok) load()
      return result
    }

  return (
    <ActionPanel>
      <div style={{ display: 'grid', gap: '12px' }}>
        <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '10px' }}>
          {thread.messages.map((m) => (
            <li
              key={m.id}
              style={{
                border: '1px solid var(--theme-elevation-150)',
                borderLeft: `4px solid ${m.internal ? 'var(--theme-warning-500)' : m.fromStaff ? 'var(--theme-elevation-400)' : 'var(--theme-success-500)'}`,
                borderRadius: 'var(--style-radius-s)',
                padding: '10px 14px',
                background: m.internal ? 'var(--theme-warning-50)' : undefined,
              }}
            >
              <small style={{ color: 'var(--theme-elevation-600)' }}>
                {m.author}
                {m.internal ? ' (internal note)' : m.fromStaff ? ' (staff)' : ' (learner)'},{' '}
                {when(m.at)}
              </small>
              <p style={{ whiteSpace: 'pre-line', margin: '6px 0 0' }}>{m.body}</p>
            </li>
          ))}
        </ol>
        {thread.status !== 'closed' ? (
          <>
            <ActionForm title="Reply" action={after(supportReplyAdmin)} submitLabel="Send">
              <ActionValue name="requestId" value={requestId} />
              <ActionField label="Message" name="body" type="textarea" required />
              <ActionField
                label="Internal note (not sent to the learner)"
                name="internal"
                type="checkbox"
              />
              <ActionField label="Mark as solved after replying" name="resolve" type="checkbox" />
            </ActionForm>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              {thread.status !== 'resolved' && (
                <ActionForm action={after(supportStatusAdmin)} submitLabel="Mark as solved">
                  <ActionValue name="requestId" value={requestId} />
                  <ActionValue name="event" value="resolved" />
                </ActionForm>
              )}
              <ActionForm action={after(supportStatusAdmin)} submitLabel="Close request" danger>
                <ActionValue name="requestId" value={requestId} />
                <ActionValue name="event" value="closed" />
              </ActionForm>
            </div>
          </>
        ) : (
          <p>This request is closed.</p>
        )}
      </div>
    </ActionPanel>
  )
}
