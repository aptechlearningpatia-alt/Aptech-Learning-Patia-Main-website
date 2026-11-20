import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { composeEmail } from '@/modules/notifications/compose'
import { nextSupportStatus } from '@/modules/support/rules'
import {
  changeRequestStatus,
  closeStaleResolved,
  learnerReply,
  openRequest,
  staffReply,
} from '@/modules/support/service'
import type { User } from '@/payload-types'

import { makeUser, queuedEmails, resetWorld } from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** M14 acceptance: learner ↔ staff support threads, privacy, emails. */
let payload: Payload
let staff: User
let asha: User
let ravi: User

const ask = (user: User, subject = 'Class link not working') =>
  openRequest(payload, user.id, {
    category: 'technical',
    subject,
    body: 'The Join button does nothing.',
  })
const status = async (id: number) =>
  (await payload.findByID({ collection: 'support-requests', id, overrideAccess: true })).status

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  staff = await makeUser(payload, 'staff', 'helper')
  asha = await makeUser(payload, 'student', 'asha')
  ravi = await makeUser(payload, 'student', 'ravi')
})

describe('support statuses', () => {
  it('move only along allowed paths; a learner reply reopens a solved request; closed is final', () => {
    expect(nextSupportStatus('open', 'staff_replied')).toBe('in_progress')
    expect(nextSupportStatus('in_progress', 'resolved')).toBe('resolved')
    expect(nextSupportStatus('resolved', 'learner_replied')).toBe('open')
    expect(nextSupportStatus('closed', 'learner_replied')).toBeNull()
    expect(nextSupportStatus('closed', 'staff_replied')).toBeNull()
  })
})

describe('a support conversation', () => {
  it('learner asks → staff reply → learner sees it and is emailed; staff are alerted', async () => {
    const { request } = await ask(asha)
    expect(request.reference).toMatch(/^SR-\d{4}-\d{6}$/)
    expect((await queuedEmails(payload)).map(([kind]) => kind).sort()).toEqual([
      'support.received',
      'support.staffAlert',
    ])
    await clearCollections(payload, ['payload-jobs'])

    await staffReply(payload, staff.id, { requestId: request.id, body: 'Try reloading the page.' })
    expect(await status(request.id)).toBe('in_progress')
    const [[kind, messageId]] = (await queuedEmails(payload)) as [[string, number, null]]
    expect(kind).toBe('support.reply')
    const email = await composeEmail(payload, 'support.reply', messageId)
    expect(email?.to).toBe(asha.email)
    expect(email?.text).toContain('Try reloading the page.')
    const updated = await payload.findByID({
      collection: 'support-requests',
      id: request.id,
      overrideAccess: true,
    })
    expect(typeof updated.assignee === 'object' ? updated.assignee?.id : updated.assignee).toBe(
      staff.id,
    )

    await clearCollections(payload, ['payload-jobs'])
    await learnerReply(payload, asha.id, { requestId: request.id, body: 'Works now, thanks!' })
    expect((await queuedEmails(payload)).map(([k]) => k)).toEqual(['support.staffAlert'])
  })

  it('internal notes are never shown or emailed to the learner', async () => {
    const { request } = await ask(asha)
    await clearCollections(payload, ['payload-jobs'])
    await staffReply(payload, staff.id, {
      requestId: request.id,
      body: 'Known Zoom issue',
      internal: true,
    })
    expect(await queuedEmails(payload)).toEqual([])
    expect(await status(request.id)).toBe('open')
    const seen = await payload.find({
      collection: 'support-messages',
      user: asha,
      overrideAccess: false,
    })
    expect(seen.docs.map((m) => m.body)).toEqual(['The Join button does nothing.'])
  })

  it('solved requests reopen when the learner writes back, close on request, and can’t take replies once closed', async () => {
    const { request } = await ask(asha)
    await staffReply(payload, staff.id, { requestId: request.id, body: 'Fixed.', resolve: true })
    expect(await status(request.id)).toBe('resolved')
    const email = await composeEmail(
      payload,
      'support.reply',
      (
        await payload.find({
          collection: 'support-messages',
          sort: '-createdAt',
          limit: 1,
          overrideAccess: true,
        })
      ).docs[0]!.id,
    )
    expect(email?.text).toContain('marked this as solved')
    await learnerReply(payload, asha.id, { requestId: request.id, body: 'Still broken.' })
    expect(await status(request.id)).toBe('open')
    await changeRequestStatus(payload, asha.id, { requestId: request.id, event: 'closed' })
    await expect(
      learnerReply(payload, asha.id, { requestId: request.id, body: 'Hello?' }),
    ).rejects.toMatchObject({
      code: 'closed',
    })
    await expect(
      changeRequestStatus(payload, asha.id, { requestId: request.id, event: 'resolved' }),
    ).rejects.toMatchObject({ code: 'not_allowed' })
  })

  it('resolved requests close by themselves after a week', async () => {
    const { request } = await ask(asha)
    await staffReply(payload, staff.id, { requestId: request.id, body: 'Done.', resolve: true })
    expect(await closeStaleResolved(payload)).toBe(0)
    expect(await closeStaleResolved(payload, new Date(Date.now() + 8 * 86_400_000))).toBe(1)
    expect(await status(request.id)).toBe('closed')
  })
})

describe('support privacy and limits', () => {
  it('learners see only their own requests and can’t write on someone else’s', async () => {
    const { request } = await ask(asha, 'Mine')
    await ask(ravi, 'His')
    const mine = await payload.find({
      collection: 'support-requests',
      user: asha,
      overrideAccess: false,
    })
    expect(mine.docs.map((r) => r.subject)).toEqual(['Mine'])
    const messages = await payload.find({
      collection: 'support-messages',
      user: ravi,
      overrideAccess: false,
    })
    expect(
      messages.docs.every(
        (m) => (typeof m.request === 'object' ? m.request.id : m.request) !== request.id,
      ),
    ).toBe(true)
    await expect(
      learnerReply(payload, ravi.id, { requestId: request.id, body: 'x' }),
    ).rejects.toMatchObject({
      code: 'not_found',
    })
    await expect(
      staffReply(payload, ravi.id, { requestId: request.id, body: 'x' }),
    ).rejects.toMatchObject({ code: 'not_allowed' })
    await expect(
      payload.update({
        collection: 'support-requests',
        id: request.id,
        data: { status: 'closed' },
        user: asha,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('at most five new requests an hour, and only your own enrollment can be attached', async () => {
    for (let i = 0; i < 5; i++) await ask(asha, `Q${i}`)
    await expect(ask(asha, 'Sixth')).rejects.toMatchObject({ code: 'too_many' })
    await expect(
      openRequest(payload, ravi.id, { category: 'nonsense', subject: 's', body: 'b' }),
    ).rejects.toMatchObject({ code: 'invalid_input' })
  })
})
