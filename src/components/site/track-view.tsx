'use client'

import { useEffect } from 'react'

// Effects can run twice for one view (React development mode); report each event once per page load.
const reported = new Set<string>()

/** Browser events a page may report (allow-listed again by /analytics/event). */
export type BrowserEvent = 'course_view' | 'finder_started' | 'finder_completed'

/**
 * Reports a browser event once per page load with a beacon that never delays
 * navigation. Bots that don't run JavaScript aren't counted.
 */
export function reportEvent(name: BrowserEvent, course?: number): void {
  const key = `${name}:${course ?? ''}:${window.location.pathname}:${performance.timeOrigin}`
  if (reported.has(key)) return
  reported.add(key)
  const body = JSON.stringify({ name, path: window.location.pathname, course })
  navigator.sendBeacon('/analytics/event', new Blob([body], { type: 'application/json' }))
}

/** Reports a page view of a course once, after hydration. */
export function TrackView({ courseId }: { courseId: number }) {
  useEffect(() => {
    reportEvent('course_view', courseId)
  }, [courseId])
  return null
}
