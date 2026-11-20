'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

/**
 * A soft fade-and-rise of the page's content (`#main`) after moving to
 * another page inside the site (D104). Never on the first load, so the
 * largest paint isn't held back, and never with reduced motion. It only
 * animates opacity and transform, so nothing on the page shifts. Renders
 * nothing.
 */
export function PageTransition() {
  const pathname = usePathname()
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    document.getElementById('main')?.animate(
      [
        { opacity: 0, transform: 'translateY(0.5rem)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }, [pathname])

  return null
}
