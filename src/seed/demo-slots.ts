import type { Payload } from 'payload'

import { addDays, DEFAULT_TIMEZONE, todayIn, zonedTimeToUtc } from '@/lib/time'

/**
 * Sample demo slots over the next ~10 days, one per programme plus general
 * ones (the older single-level courses are retired, D98). Fictional; replace
 * before launch.
 */
const TEMPLATES: {
  title: string
  course?: string
  offsetDays: number
  time: string
  capacity: number
}[] = [
  {
    title: 'AI & Machine Learning demo',
    course: 'ai-and-machine-learning',
    offsetDays: 2,
    time: '19:30',
    capacity: 25,
  },
  {
    title: 'Full Stack with AI demo',
    course: 'full-stack-with-ai',
    offsetDays: 3,
    time: '20:00',
    capacity: 30,
  },
  { title: 'Ask-us-anything demo', offsetDays: 4, time: '11:00', capacity: 40 },
  {
    title: 'Data Science & Analytics demo',
    course: 'data-science-and-analytics',
    offsetDays: 5,
    time: '11:00',
    capacity: 30,
  },
  {
    title: 'Cloud & DevOps demo',
    course: 'cloud-and-devops',
    offsetDays: 7,
    time: '19:00',
    capacity: 2,
  },
  { title: 'Ask-us-anything demo', offsetDays: 9, time: '18:30', capacity: 40 },
]

/** Creates sample demo slots unless an identical one (same title and start) exists. */
export async function seedDemoSlots(payload: Payload): Promise<void> {
  const today = todayIn(DEFAULT_TIMEZONE)
  let created = 0
  for (const slot of TEMPLATES) {
    const startsAt = zonedTimeToUtc(
      addDays(today, slot.offsetDays),
      slot.time,
      DEFAULT_TIMEZONE,
    ).toISOString()
    const existing = await payload.count({
      collection: 'demo-slots',
      where: { title: { equals: slot.title }, startsAt: { equals: startsAt } },
      overrideAccess: true,
    })
    if (existing.totalDocs) continue
    const course = slot.course
      ? (
          await payload.find({
            collection: 'courses',
            where: { slug: { equals: slot.course } },
            limit: 1,
            overrideAccess: true,
          })
        ).docs[0]
      : undefined
    await payload.create({
      collection: 'demo-slots',
      data: {
        title: slot.title,
        course: course?.id,
        startsAt,
        durationMinutes: 45,
        timezone: DEFAULT_TIMEZONE,
        capacity: slot.capacity,
        seatsBooked: 0,
        meetingLink: `https://meet.example.com/demo-${slot.offsetDays}`,
        status: 'scheduled',
      },
      overrideAccess: true,
    })
    created++
  }
  payload.logger.info(`Seed: demo-slots — ${created} created`)
}
