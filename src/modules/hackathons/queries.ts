import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import type { Course, Hackathon, HackathonEntry, User } from '@/payload-types'

import { type HackathonPhase, hackathonPhase, initials } from './rules'

/**
 * Public reads for hackathons. Events load with access control on and no user
 * (so drafts, questions and reviewers never appear). Entries aren't public:
 * only published results are read, and only their safe fields leave here.
 */
const payload = () => getPayload({ config })

/** Published (and closed) events by phase, soonest first. */
export async function listHackathons(now = new Date()) {
  const { docs } = await (
    await payload()
  ).find({
    collection: 'hackathons',
    sort: 'opensAt',
    depth: 0,
    pagination: false,
    overrideAccess: false,
  })
  const byPhase: Record<HackathonPhase, Hackathon[]> = {
    active: [],
    upcoming: [],
    review: [],
    completed: [],
  }
  for (const event of docs as Hackathon[]) byPhase[hackathonPhase(event, now)].push(event)
  byPhase.completed.reverse()
  return byPhase
}

/** A winner as anyone may see them: a name only with consent, never contact details. */
export type PublicResult = {
  event: { title: string; slug: string }
  rank: number
  award: string | null
  name: string
  summary: string
  course: string | null
}

/** Published results of the given events (or all), best rank first. */
export async function publishedResults(eventIds?: number[]): Promise<PublicResult[]> {
  const p = await payload()
  const { docs: events } = await p.find({
    collection: 'hackathons',
    where: {
      resultsPublishedAt: { exists: true },
      ...(eventIds && { id: { in: eventIds } }),
    },
    sort: '-closesAt',
    depth: 0,
    pagination: false,
    overrideAccess: false,
  })
  if (!events.length) return []
  const { docs: entries } = await p.find({
    collection: 'hackathon-entries',
    where: { hackathon: { in: events.map((e) => e.id) }, rank: { exists: true } },
    sort: 'rank',
    depth: 1,
    pagination: false,
    overrideAccess: true,
  })
  const eventById = new Map((events as Hackathon[]).map((e) => [e.id, e]))
  return (entries as HackathonEntry[])
    .filter((e) => e.rank && e.publicSummary)
    .map((e) => {
      const event = eventById.get(typeof e.hackathon === 'object' ? e.hackathon.id : e.hackathon)!
      const learner = e.learner as User
      return {
        event: { title: event.title, slug: event.slug! },
        rank: e.rank!,
        award: e.award ?? null,
        name: e.showName ? learner.name : initials(learner.name),
        summary: e.publicSummary!,
        course: e.course && typeof e.course === 'object' ? (e.course as Course).title : null,
      }
    })
}

/** Published results matching a search across event title, winner name and course. */
export async function searchResults(q: string): Promise<PublicResult[]> {
  const term = q.trim().toLowerCase().slice(0, 100)
  const results = await publishedResults()
  if (!term) return results
  return results.filter((r) =>
    [r.event.title, r.name, r.course ?? ''].some((text) => text.toLowerCase().includes(term)),
  )
}
