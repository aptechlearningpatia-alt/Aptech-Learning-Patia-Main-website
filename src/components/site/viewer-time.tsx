'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import { intlLocales } from '@/i18n/config'
import { formatInstant, sameClock } from '@/lib/time'
import { cn } from '@/lib/utils'

const subscribe = () => () => {}
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const serverZone = () => null

/**
 * The same instant in the visitor's own timezone, e.g. "First class in your
 * time: Sat, 31 Oct, 10:00 am EDT". Renders nothing on the server and when
 * the visitor's clock already matches the batch's.
 */
export function ViewerTime({
  instant,
  batchTimeZone,
  label = 'firstClassYourTime',
  className,
}: {
  instant: string
  batchTimeZone: string
  label?: 'yourTime' | 'firstClassYourTime'
  className?: string
}) {
  const t = useTranslations('schedule')
  const locale = useLocale()
  const viewerZone = useSyncExternalStore(subscribe, browserZone, serverZone)
  if (!viewerZone) return null

  const at = new Date(instant)
  if (sameClock(viewerZone, batchTimeZone, at)) return null

  return (
    <span data-testid="viewer-time" className={cn('text-muted-foreground', className)}>
      {t(label)} {formatInstant(at, viewerZone, intlLocales[locale])}
    </span>
  )
}
