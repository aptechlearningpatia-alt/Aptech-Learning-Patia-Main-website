'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * A number that counts up from zero the first time it scrolls into view
 * (D104). The server renders the real value, so without JavaScript, with
 * reduced motion or when it is already on screen at load, the number is
 * simply there. Its width is fixed to the final number's digits, so nothing
 * around it moves while it counts.
 */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value)
  const el = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = el.current
    if (!node || value <= 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (node.getBoundingClientRect().top < window.innerHeight) return
    setShown(0)
    let frame = 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        const start = performance.now()
        const tick = (now: number) => {
          const progress = Math.min(1, (now - start) / 900)
          // Ease out: fast at first, settling on the value.
          setShown(Math.round(value * (1 - (1 - progress) ** 3)))
          if (progress < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      },
      { threshold: 0.6 },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [value])

  return (
    <span
      ref={el}
      className={className}
      style={{ display: 'inline-block', minWidth: `${String(value).length}ch` }}
    >
      {shown}
    </span>
  )
}
