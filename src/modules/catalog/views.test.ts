import { describe, expect, it } from 'vitest'

import { createFormat } from '@/i18n/format'

import { lowestFee, nextBatch, toBatchView } from './views'

const format = createFormat('en')

const now = new Date('2026-10-20T12:00:00Z')
const batch = {
  id: 1,
  code: 'PYF-EVE-A',
  status: 'open' as const,
  startDate: '2026-11-02',
  endDate: '2026-12-11',
  weekdays: ['mon', 'wed', 'fri'] as ('mon' | 'wed' | 'fri')[],
  startTime: '19:30',
  durationMinutes: 90,
  timezone: 'Asia/Kolkata',
  capacity: 30,
  feePaise: 899900,
  inclusions: [{ item: 'Live classes' }, { item: 'Recordings' }],
  enrollmentOpensAt: null,
  enrollmentClosesAt: null,
}

describe('toBatchView', () => {
  it('summarises a batch for public pages', () => {
    const view = toBatchView(batch, { seatsTaken: 4, now, format })!
    expect(view).toMatchObject({
      code: 'PYF-EVE-A',
      status: 'open',
      days: 'Mon, Wed and Fri',
      time: '7:30 pm IST',
      dates: '2 Nov – 11 Dec 2026',
      firstClassAt: '2026-11-02T14:00:00.000Z',
      tags: ['weekday', 'evening'],
      seatsLeft: 26,
      fee: '₹8,999',
      inclusions: ['Live classes', 'Recordings'],
      canEnroll: true,
      offersWaitlist: false,
    })
  })

  it('never exposes the private class link', () => {
    const view = toBatchView({ ...batch, meetingLink: 'https://secret' } as typeof batch, {
      seatsTaken: 0,
      now,
      format,
    })
    expect(JSON.stringify(view)).not.toContain('secret')
  })

  it('returns null for drafts', () => {
    expect(
      toBatchView({ ...batch, status: 'draft' as never }, { seatsTaken: 0, now, format }),
    ).toBeNull()
  })

  it('marks full batches for the waitlist', () => {
    const view = toBatchView(batch, { seatsTaken: 30, now, format })!
    expect(view.status).toBe('full')
    expect(view.canEnroll).toBe(false)
    expect(view.offersWaitlist).toBe(true)
  })

  it('names the zone the batch runs in', () => {
    const view = toBatchView(
      { ...batch, timezone: 'America/New_York', startTime: '19:00' },
      { seatsTaken: 0, now, format },
    )!
    expect(view.time).toBe('7 pm EST')
  })
})

describe('lowestFee', () => {
  const view = (feePaise: number, status: 'open' | 'upcoming' | 'closed') => ({
    ...toBatchView(batch, { seatsTaken: 0, now, format })!,
    feePaise,
    status,
  })

  it('ignores closed and cancelled batches', () => {
    expect(
      lowestFee([view(900000, 'open'), view(500000, 'closed'), view(700000, 'upcoming')]),
    ).toBe(700000)
  })

  it('is null when nothing is bookable', () => {
    expect(lowestFee([view(500000, 'closed')])).toBeNull()
  })
})

describe('nextBatch', () => {
  it('prefers an open batch over an upcoming one', () => {
    const open = { ...toBatchView(batch, { seatsTaken: 0, now, format })!, id: 2 }
    const upcoming = { ...open, id: 1, status: 'upcoming' as const }
    expect(nextBatch([upcoming, open])?.id).toBe(2)
    expect(nextBatch([upcoming])?.id).toBe(1)
  })
})
