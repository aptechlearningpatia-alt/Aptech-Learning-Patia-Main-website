import { describe, expect, it } from 'vitest'

import {
  batchDisplayStatus,
  BATCH_STATUSES,
  canEnroll,
  type DisplayStatusInput,
  offersWaitlist,
  seatsLeft,
} from './rules'

const now = new Date('2026-11-01T12:00:00Z')
const input = (overrides: Partial<DisplayStatusInput> = {}): DisplayStatusInput => ({
  status: 'open',
  capacity: 30,
  seatsTaken: 10,
  now,
  ...overrides,
})

describe('batchDisplayStatus', () => {
  it('hides drafts', () => {
    expect(batchDisplayStatus(input({ status: 'draft' }))).toBeNull()
  })

  it('maps staff statuses to what visitors see', () => {
    expect(batchDisplayStatus(input({ status: 'scheduled' }))).toBe('upcoming')
    expect(batchDisplayStatus(input({ status: 'open' }))).toBe('open')
    expect(batchDisplayStatus(input({ status: 'closed' }))).toBe('closed')
    expect(batchDisplayStatus(input({ status: 'in_progress' }))).toBe('closed')
    expect(batchDisplayStatus(input({ status: 'completed' }))).toBe('closed')
    expect(batchDisplayStatus(input({ status: 'cancelled' }))).toBe('cancelled')
  })

  it('shows Full when every seat is taken (or over-taken)', () => {
    expect(batchDisplayStatus(input({ seatsTaken: 30 }))).toBe('full')
    expect(batchDisplayStatus(input({ seatsTaken: 31 }))).toBe('full')
    expect(batchDisplayStatus(input({ seatsTaken: 29 }))).toBe('open')
  })

  it('respects the enrollment window', () => {
    const later = new Date('2026-11-05T00:00:00Z')
    const earlier = new Date('2026-10-01T00:00:00Z')
    expect(batchDisplayStatus(input({ enrollmentOpensAt: later }))).toBe('upcoming')
    expect(batchDisplayStatus(input({ enrollmentClosesAt: earlier }))).toBe('closed')
    expect(batchDisplayStatus(input({ enrollmentClosesAt: now }))).toBe('closed') // closes at that instant
    expect(
      batchDisplayStatus(input({ enrollmentOpensAt: earlier, enrollmentClosesAt: later })),
    ).toBe('open')
  })

  it('a cancelled batch stays Cancelled even if seats or dates would say otherwise', () => {
    expect(batchDisplayStatus(input({ status: 'cancelled', seatsTaken: 30 }))).toBe('cancelled')
  })

  it('handles every staff status', () => {
    for (const status of BATCH_STATUSES) {
      expect(() => batchDisplayStatus(input({ status }))).not.toThrow()
    }
  })
})

describe('canEnroll / offersWaitlist', () => {
  it('only Open batches accept enrollment', () => {
    expect(canEnroll(input())).toBe(true)
    expect(canEnroll(input({ seatsTaken: 30 }))).toBe(false)
    expect(canEnroll(input({ status: 'scheduled' }))).toBe(false)
  })

  it('Full and Closed batches offer a waitlist; Upcoming and Cancelled do not', () => {
    expect(offersWaitlist(input({ seatsTaken: 30 }))).toBe(true)
    expect(offersWaitlist(input({ status: 'closed' }))).toBe(true)
    expect(offersWaitlist(input({ status: 'scheduled' }))).toBe(false)
    expect(offersWaitlist(input({ status: 'cancelled' }))).toBe(false)
    expect(offersWaitlist(input())).toBe(false)
  })
})

describe('seatsLeft', () => {
  it('never goes negative', () => {
    expect(seatsLeft(30, 10)).toBe(20)
    expect(seatsLeft(30, 35)).toBe(0)
  })
})
