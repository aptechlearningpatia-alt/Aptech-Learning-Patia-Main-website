import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

/**
 * A panel for content that belongs together (a form, a list, a summary):
 * raised white (dark grey in the dark theme), or black for a feature panel
 * (everything inside it uses the dark palette).
 */
export function Sheet({
  className,
  variant = 'raised',
  ...props
}: ComponentProps<'div'> & { variant?: 'raised' | 'black' }) {
  return (
    <div
      className={cn('sheet', variant === 'black' && 'on-black bg-paper', className)}
      {...props}
    />
  )
}
