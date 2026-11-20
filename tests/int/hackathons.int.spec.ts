import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { publishedResults, searchResults } from '@/modules/hackathons/queries'
import {
  getHackathonPage,
  hackathonForReview,
  hackathonsFor,
  joinHackathon,
  publishResults,
  saveEntry,
  scoreEntry,
  setResult,
} from '@/modules/hackathons/service'
import { composeEmail } from '@/modules/notifications/compose'
import type { Batch, Course, Hackathon, HackathonEntry, User } from '@/payload-types'

import {
  enrollConfirmed,
  makeBatch,
  makeCourse,
  makeUser,
  queuedEmails,
  resetWorld,
} from '../helpers/fixtures'

/** M18 acceptance: the hackathon pilot (SPEC 5.15, D58–D59). */
let payload: Payload
let course: Course
let otherCourse: Course
let batch: Batch
let staff: User
let reviewer: User
let outsider: User
let asha: User
let bilal: User
let chen: User

const HOUR = 3_600_000
const base = Date.now()
const afterClose = new Date(base + 25 * HOUR)
let counter = 0

const paragraph = (text: string) => ({
  root: {
    type: 'root',
    version: 1,
    format: '' as const,
    indent: 0,
    direction: 'ltr' as const,
    children: [
      {
        type: 'paragraph',
        version: 1,
        format: '',
        indent: 0,
        direction: 'ltr',
        textFormat: 0,
        children: [
          { type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' },
        ],
      },
    ],
  },
})

/** A published event open from an hour ago until 24 hours from now. */
const makeEvent = async (extra: Partial<Hackathon> = {}) =>
  (await payload.create({
    collection: 'hackathons',
    data: {
      title: `Fix the bug ${++counter}`,
      topic: 'Debugging',
      difficulty: 'beginner',
      summary: 'Find and fix two bugs.',
      opensAt: new Date(base - HOUR).toISOString(),
      closesAt: new Date(base + 24 * HOUR).toISOString(),
      timezone: 'Asia/Kolkata',
      eligibility: 'all_students',
      task: paragraph('Read the code and fix it.'),
      assistancePolicy: 'Documentation and AI tools are allowed; explain your fix yourself.',
      answerFormat: 'text',
      allowResubmission: false,
      tieBreak: 'Earliest submission wins a tie.',
      questions: [{ prompt: 'What is the first bug?' }, { prompt: 'What is the second bug?' }],
      reviewers: [reviewer.id],
      status: 'published',
      ...extra,
    },
    overrideAccess: true,
  })) as Hackathon

const answersFor = (event: Hackathon, text = 'An off-by-one in the loop.') =>
  Object.fromEntries((event.questions ?? []).map((q) => [q.id!, text]))

const submit = (
  event: Hackathon,
  learner: User,
  opts: { text?: string; showName?: boolean } = {},
) =>
  saveEntry(
    payload,
    learner.id,
    { slug: event.slug!, answers: answersFor(event, opts.text), showName: !!opts.showName },
    { submit: true },
  )

const scores = { Correctness: 9, Approach: 8, Explanation: 7, 'Completeness and presentation': 10 }

const entriesOf = async (eventId: number) =>
  (
    await payload.find({
      collection: 'hackathon-entries',
      where: { hackathon: { equals: eventId } },
      pagination: false,
      overrideAccess: true,
    })
  ).docs as HackathonEntry[]

const refusal = (code: string) => expect.objectContaining({ name: 'HackathonError', code })

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await resetWorld(payload)
  staff = await makeUser(payload, 'staff', 'desk')
  reviewer = await makeUser(payload, 'instructor', 'judge')
  outsider = await makeUser(payload, 'instructor', 'bystander')
  course = await makeCourse(payload, 'Python Foundations')
  otherCourse = await makeCourse(payload, 'Data Basics')
  batch = await makeBatch(payload, course)
  asha = await makeUser(payload, 'student', 'asha', { name: 'Asha Rao' })
  bilal = await makeUser(payload, 'student', 'bilal', { name: 'Bilal Khan' })
  chen = await makeUser(payload, 'student', 'chen', { name: 'Chen Li' })
  await enrollConfirmed(payload, batch, asha, staff)
  await enrollConfirmed(payload, batch, bilal, staff)
  await enrollConfirmed(payload, await makeBatch(payload, otherCourse), chen, staff)
})

describe('eligibility and visibility', () => {
  it('only eligible signed-in students can join; the course they joined through is kept', async () => {
    const event = await makeEvent({ eligibility: 'courses', eligibleCourses: [course.id] })
    const entry = await joinHackathon(payload, asha.id, event.slug!)
    expect(entry.status).toBe('joined')
    expect(entry.course).toBe(course.id)
    await expect(joinHackathon(payload, chen.id, event.slug!)).rejects.toEqual(
      refusal('not_eligible'),
    )
    await expect(joinHackathon(payload, reviewer.id, event.slug!)).rejects.toEqual(
      refusal('not_eligible'),
    )
    // A student who hasn't joined can't submit.
    await expect(submit(event, bilal)).rejects.toEqual(refusal('not_open'))

    const byBatch = await makeEvent({ eligibility: 'batches', eligibleBatches: [batch.id] })
    await expect(joinHackathon(payload, chen.id, byBatch.slug!)).rejects.toEqual(
      refusal('not_eligible'),
    )
    expect((await joinHackathon(payload, bilal.id, byBatch.slug!)).status).toBe('joined')
  })

  it('joining twice (even at the same time) leaves one entry', async () => {
    const event = await makeEvent()
    const [a, b] = await Promise.all([
      joinHackathon(payload, asha.id, event.slug!),
      joinHackathon(payload, asha.id, event.slug!),
    ])
    expect(a.id).toBe(b.id)
    expect(await entriesOf(event.id)).toHaveLength(1)
  })

  it('questions stay hidden until the learner has joined and the event is open', async () => {
    const upcoming = await makeEvent({
      opensAt: new Date(base + HOUR).toISOString(),
      closesAt: new Date(base + 24 * HOUR).toISOString(),
    })
    // Through the API, nobody but staff reads questions or reviewers.
    const viaApi = await payload.findByID({
      collection: 'hackathons',
      id: upcoming.id,
      user: asha,
      overrideAccess: false,
    })
    expect(viaApi.questions ?? []).toEqual([])
    expect(viaApi.reviewers).toBeUndefined()

    expect((await getHackathonPage(payload, upcoming.slug!, null))?.questions).toBeNull()
    await joinHackathon(payload, asha.id, upcoming.slug!)
    const waiting = await getHackathonPage(payload, upcoming.slug!, asha)
    expect(waiting?.phase).toBe('upcoming')
    expect(waiting?.questions).toBeNull()
    expect(waiting?.event.questions).toBeNull()
    // Before it opens, nothing can be saved.
    await expect(submit(upcoming, asha)).rejects.toEqual(refusal('not_open'))

    const open = await getHackathonPage(payload, upcoming.slug!, asha, new Date(base + 2 * HOUR))
    expect(open?.phase).toBe('active')
    expect(open?.questions).toHaveLength(2)
    // Eligible but not joined: still hidden.
    expect(
      (await getHackathonPage(payload, upcoming.slug!, bilal, new Date(base + 2 * HOUR)))
        ?.questions,
    ).toBeNull()
  })

  it('drafts are invisible outside staff; staff can preview them', async () => {
    const draft = await makeEvent({ status: 'draft' })
    const visible = await payload.find({ collection: 'hackathons', overrideAccess: false })
    expect(visible.docs.map((d) => d.id)).not.toContain(draft.id)
    expect(await getHackathonPage(payload, draft.slug!, asha)).toBeNull()
    await expect(joinHackathon(payload, asha.id, draft.slug!)).rejects.toEqual(refusal('not_found'))
    expect((await getHackathonPage(payload, draft.slug!, staff))?.preview).toBe(true)
  })

  it('nobody sees another learner’s answers', async () => {
    const event = await makeEvent()
    const judged = await makeEvent()
    await joinHackathon(payload, asha.id, event.slug!)
    await submit(event, asha)
    await joinHackathon(payload, bilal.id, judged.slug!)
    await submit(judged, bilal)

    const asBilal = await payload.find({
      collection: 'hackathon-entries',
      depth: 0,
      user: bilal,
      overrideAccess: false,
    })
    expect(asBilal.docs.map((d) => d.learner)).toEqual([bilal.id])
    // Learners can't read their own scores or results through the API.
    expect(asBilal.docs[0]?.totalScore).toBeUndefined()

    const asBystander = await payload.find({
      collection: 'hackathon-entries',
      user: outsider,
      overrideAccess: false,
    })
    expect(asBystander.docs).toHaveLength(0)
    // The assigned reviewer reads the entries of the events they judge.
    const asReviewer = await payload.find({
      collection: 'hackathon-entries',
      user: reviewer,
      overrideAccess: false,
    })
    expect(asReviewer.docs).toHaveLength(2)
    expect(await hackathonForReview(payload, outsider, event.slug!)).toBeNull()
    expect((await hackathonForReview(payload, reviewer, event.slug!))?.entries).toHaveLength(1)
    // Learners can't write entries through the API.
    await expect(
      payload.update({
        collection: 'hackathon-entries',
        id: asBilal.docs[0]!.id,
        data: { status: 'reviewed' },
        user: bilal,
        overrideAccess: false,
      }),
    ).rejects.toMatchObject({ status: 403 })
  })

  it('the dashboard lists open events the learner can join or has joined', async () => {
    const open = await makeEvent()
    const forOthers = await makeEvent({ eligibility: 'courses', eligibleCourses: [otherCourse.id] })
    await makeEvent({ status: 'draft' })
    await joinHackathon(payload, asha.id, open.slug!)
    const events = await hackathonsFor(payload, asha)
    expect(events.map((e) => [e.event.id, e.status])).toEqual([[open.id, 'joined']])
    expect((await hackathonsFor(payload, chen)).map((e) => e.event.id).sort()).toEqual(
      [open.id, forOthers.id].sort(),
    )
    expect(await hackathonsFor(payload, reviewer)).toEqual([])
  })
})

describe('drafts and submissions', () => {
  it('saves drafts, submits with a reference time, and refuses incomplete or invalid work', async () => {
    const event = await makeEvent({ answerFormat: 'text_and_link' })
    await joinHackathon(payload, asha.id, event.slug!)
    const [first] = event.questions!
    const draft = await saveEntry(
      payload,
      asha.id,
      { slug: event.slug!, answers: { [first!.id!]: 'half done' }, showName: false },
      { submit: false },
    )
    expect(draft.entry.status).toBe('draft')
    expect(draft.entry.submittedAt).toBeFalsy()

    await expect(submit(event, asha)).rejects.toEqual(refusal('incomplete'))
    await expect(
      saveEntry(
        payload,
        asha.id,
        { slug: event.slug!, answers: answersFor(event), link: 'ftp://x', showName: false },
        { submit: true },
      ),
    ).rejects.toEqual(refusal('invalid_input'))

    const at = new Date(base + 2 * HOUR)
    const { entry } = await saveEntry(
      payload,
      asha.id,
      {
        slug: event.slug!,
        answers: answersFor(event),
        link: 'https://github.com/asha/fix',
        showName: true,
      },
      { submit: true, now: at },
    )
    expect(entry).toMatchObject({
      status: 'submitted',
      submissionCount: 1,
      showName: true,
      link: 'https://github.com/asha/fix',
    })
    expect(new Date(entry.submittedAt!).getTime()).toBe(at.getTime())
  })

  it('the deadline holds for a form opened before closing', async () => {
    const event = await makeEvent()
    await joinHackathon(payload, asha.id, event.slug!)
    // The page (and its form) loaded while open…
    expect((await getHackathonPage(payload, event.slug!, asha))?.phase).toBe('active')
    // …but the save arrives after the deadline.
    await expect(
      saveEntry(
        payload,
        asha.id,
        { slug: event.slug!, answers: answersFor(event), showName: false },
        { submit: true, now: afterClose },
      ),
    ).rejects.toEqual(refusal('closed'))
    await expect(joinHackathon(payload, bilal.id, event.slug!, afterClose)).rejects.toEqual(
      refusal('closed'),
    )
    expect((await entriesOf(event.id))[0]?.status).toBe('joined')
  })

  it('repeated or simultaneous submits leave one final submission', async () => {
    const event = await makeEvent()
    await joinHackathon(payload, asha.id, event.slug!)
    const results = await Promise.all([submit(event, asha), submit(event, asha)])
    expect(results.filter((r) => r.alreadySubmitted)).toHaveLength(1)
    const entries = await entriesOf(event.id)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.submissionCount).toBe(1)
  })

  it('a submission is final unless the event allows replacing it before the deadline', async () => {
    const final = await makeEvent()
    await joinHackathon(payload, asha.id, final.slug!)
    await submit(final, asha)
    await expect(submit(final, asha, { text: 'A different answer.' })).rejects.toEqual(
      refusal('locked'),
    )
    await expect(
      saveEntry(
        payload,
        asha.id,
        { slug: final.slug!, answers: answersFor(final, 'draft over it'), showName: false },
        { submit: false },
      ),
    ).rejects.toEqual(refusal('locked'))

    const open = await makeEvent({ allowResubmission: true })
    await joinHackathon(payload, asha.id, open.slug!)
    const first = await submit(open, asha)
    const second = await submit(open, asha, { text: 'A better answer.' })
    expect(second.entry.submissionCount).toBe(2)
    expect(second.entry.firstSubmittedAt).toBe(first.entry.firstSubmittedAt)
    expect(second.entry.answers?.[0]?.answer).toBe('A better answer.')
  })
})

describe('judging and results', () => {
  /** An event where Asha (consenting to her name) and Bilal submitted. */
  async function judgedEvent() {
    const event = await makeEvent()
    await joinHackathon(payload, asha.id, event.slug!)
    await joinHackathon(payload, bilal.id, event.slug!)
    const a = (await submit(event, asha, { showName: true })).entry
    const b = (await submit(event, bilal, { showName: false })).entry
    return { event, a, b }
  }

  it('only assigned reviewers and staff score, after the deadline, 0–10 per criterion', async () => {
    const { event, a } = await judgedEvent()
    const input = { entryId: a.id, scores, feedback: 'Clear and correct.' }
    await expect(scoreEntry(payload, reviewer.id, input)).rejects.toEqual(refusal('not_ready'))
    await expect(scoreEntry(payload, outsider.id, input, afterClose)).rejects.toEqual(
      refusal('not_allowed'),
    )
    await expect(scoreEntry(payload, asha.id, input, afterClose)).rejects.toEqual(
      refusal('not_allowed'),
    )
    await expect(
      scoreEntry(
        payload,
        reviewer.id,
        { ...input, scores: { ...scores, Approach: 11 } },
        afterClose,
      ),
    ).rejects.toEqual(refusal('invalid_input'))
    const scored = await scoreEntry(payload, reviewer.id, input, afterClose)
    // 9×4 + 8×2.5 + 7×2 + 10×1.5 = 85
    expect(scored).toMatchObject({ status: 'reviewed', totalScore: 85, reviewer: reviewer.id })
    expect(scored.scores?.map((s) => [s.criterion, s.score])).toEqual(Object.entries(scores))
    expect((await hackathonForReview(payload, staff, event.slug!))?.entries).toHaveLength(2)
  })

  it('winners stay hidden until staff publish; names only with consent', async () => {
    const { event, a, b } = await judgedEvent()
    await expect(
      setResult(payload, staff.id, {
        entryId: a.id,
        rank: 1,
        award: 'Winner',
        summary: 's',
        note: '',
      }),
    ).rejects.toEqual(refusal('not_ready')) // not reviewed yet
    for (const entry of [a, b])
      await scoreEntry(
        payload,
        reviewer.id,
        { entryId: entry.id, scores, feedback: '' },
        afterClose,
      )
    await expect(
      setResult(payload, reviewer.id, {
        entryId: a.id,
        rank: 1,
        award: '',
        summary: '',
        note: '',
      }),
    ).rejects.toEqual(refusal('not_allowed'))
    await setResult(payload, staff.id, {
      entryId: a.id,
      rank: 1,
      award: 'Winner',
      summary: 'Fixed both bugs with tests.',
      note: '',
    })
    await setResult(payload, staff.id, {
      entryId: b.id,
      rank: 2,
      award: 'Runner-up',
      summary: '',
      note: '',
    })
    // Before publishing: nothing public, and no result on the learner's page.
    expect(await publishedResults()).toEqual([])
    expect((await getHackathonPage(payload, event.slug!, asha, afterClose))?.ownResult).toBeNull()
    // Every ranked entry needs a summary; only staff publish; only after closing.
    await expect(publishResults(payload, staff.id, event.id, afterClose)).rejects.toEqual(
      refusal('not_ready'),
    )
    await setResult(payload, staff.id, {
      entryId: b.id,
      rank: 2,
      award: 'Runner-up',
      summary: 'A tidy, well-explained fix.',
      note: '',
    })
    await expect(publishResults(payload, staff.id, event.id)).rejects.toEqual(refusal('not_ready'))
    await expect(publishResults(payload, reviewer.id, event.id, afterClose)).rejects.toEqual(
      refusal('not_allowed'),
    )

    // Chen joins but never submits: no results email for him.
    await joinHackathon(payload, chen.id, event.slug!)
    const { jobIds } = await publishResults(payload, staff.id, event.id, afterClose)
    expect(jobIds).toHaveLength(2)
    const results = await publishedResults()
    expect(results.map((r) => [r.rank, r.name, r.award, r.course])).toEqual([
      [1, 'Asha Rao', 'Winner', 'Python Foundations'],
      [2, 'B. K.', 'Runner-up', 'Python Foundations'],
    ])
    expect(JSON.stringify(results)).not.toContain('@')

    const page = await getHackathonPage(payload, event.slug!, asha)
    expect(page?.phase).toBe('completed')
    expect(page?.ownResult).toMatchObject({ rank: 1, total: 85, award: 'Winner' })
    const email = await composeEmail(payload, 'hackathon.results', a.id)
    expect(email?.to).toBe(asha.email)
    expect(email?.text).toContain('You placed 1st.')
    expect(email?.text).toContain(`/hackathons/${event.slug}`)
  })

  it('search finds published results by event, winner or course, and nothing unpublished', async () => {
    const { event, a } = await judgedEvent()
    await scoreEntry(payload, reviewer.id, { entryId: a.id, scores, feedback: '' }, afterClose)
    await setResult(payload, staff.id, {
      entryId: a.id,
      rank: 1,
      award: 'Winner',
      summary: 'Fixed both bugs.',
      note: '',
    })
    // A second event, judged and ranked but not published.
    const hidden = await makeEvent({ title: 'Secret sprint' })
    await joinHackathon(payload, chen.id, hidden.slug!)
    const c = (await submit(hidden, chen, { showName: true })).entry
    await scoreEntry(payload, reviewer.id, { entryId: c.id, scores, feedback: '' }, afterClose)
    await setResult(payload, staff.id, {
      entryId: c.id,
      rank: 1,
      award: 'Winner',
      summary: 'Fast.',
      note: '',
    })
    await publishResults(payload, staff.id, event.id, afterClose)

    for (const q of [event.title.toUpperCase(), 'asha', 'python'])
      expect((await searchResults(q)).map((r) => r.event.slug)).toEqual([event.slug])
    for (const q of ['Secret sprint', 'Chen', 'Data Basics'])
      expect(await searchResults(q)).toEqual([])
  })

  it('a correction after publishing needs a note, is audited and emails the learner', async () => {
    const { event, a, b } = await judgedEvent()
    for (const entry of [a, b])
      await scoreEntry(
        payload,
        reviewer.id,
        { entryId: entry.id, scores, feedback: '' },
        afterClose,
      )
    await setResult(payload, staff.id, {
      entryId: a.id,
      rank: 1,
      award: 'Winner',
      summary: 'Fixed both bugs.',
      note: '',
    })
    await publishResults(payload, staff.id, event.id, afterClose)

    const correction = { entryId: b.id, rank: 2, award: 'Runner-up', summary: 'Neat fix.' }
    await expect(setResult(payload, staff.id, { ...correction, note: '' })).rejects.toEqual(
      refusal('invalid_input'),
    )
    const { jobIds } = await setResult(payload, staff.id, {
      ...correction,
      note: 'A scoring mistake left this entry out.',
    })
    expect(jobIds).toHaveLength(1)
    expect(await queuedEmails(payload)).toContainEqual(['hackathon.resultCorrected', b.id, null])
    const email = await composeEmail(payload, 'hackathon.resultCorrected', b.id)
    expect(email?.to).toBe(bilal.email)
    expect(email?.text).toContain('A scoring mistake left this entry out.')
    expect(email?.text).toContain('You placed 2nd.')
    const { docs: logs } = await payload.find({
      collection: 'audit-logs',
      where: { action: { equals: 'hackathon.result_corrected' } },
      overrideAccess: true,
    })
    expect(logs).toHaveLength(1)
    expect((await publishedResults()).map((r) => r.name)).toEqual(['Asha Rao', 'B. K.'])
  })
})

describe('question changes', () => {
  it('after learners join, changed questions need a new note and email everyone who joined', async () => {
    const event = await makeEvent()
    // Before anyone joins, staff change questions freely.
    const edited = (await payload.update({
      collection: 'hackathons',
      id: event.id,
      data: { questions: [...event.questions!, { prompt: 'Add a test.' }] },
      overrideAccess: true,
    })) as Hackathon
    await joinHackathon(payload, asha.id, event.slug!)
    await joinHackathon(payload, bilal.id, event.slug!)

    const changed = [{ prompt: 'What is the first bug, and where?' }, ...edited.questions!.slice(1)]
    await expect(
      payload.update({
        collection: 'hackathons',
        id: event.id,
        data: { questions: changed },
        user: staff,
        overrideAccess: false,
      }),
    ).rejects.toMatchObject({ status: 400 })

    await payload.update({
      collection: 'hackathons',
      id: event.id,
      data: { questions: changed, questionsNote: 'Question 1 now asks where the bug is.' },
      user: staff,
      overrideAccess: false,
    })
    const emails = (await queuedEmails(payload)).filter(([kind]) => kind === 'hackathon.corrected')
    expect(emails.map(([, , to]) => to).sort()).toEqual([asha.id, bilal.id].sort())
    const email = await composeEmail(
      payload,
      'hackathon.corrected',
      event.id,
      undefined,
      undefined,
      asha.id,
    )
    expect(email?.to).toBe(asha.email)
    expect(email?.text).toContain('Question 1 now asks where the bug is.')
  })

  it('only staff edit events', async () => {
    const event = await makeEvent()
    await expect(
      payload.update({
        collection: 'hackathons',
        id: event.id,
        data: { title: 'Mine now' },
        user: reviewer,
        overrideAccess: false,
      }),
    ).rejects.toMatchObject({ status: 403 })
  })
})
