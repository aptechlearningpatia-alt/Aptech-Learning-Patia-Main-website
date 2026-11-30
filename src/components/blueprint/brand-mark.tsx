import Image from 'next/image'

import { cn } from '@/lib/utils'

import logo from './aptech-learning.png'

/**
 * The Aptech Learning logo: the black badge with the name and the paw. It
 * carries the name itself, so `label` is its text for screen readers (pass
 * the institute's name; leave it out where the name is already read out
 * beside it). Size it by height (`h-*`); the width follows.
 */
export function BrandMark({ className, label = '' }: { className?: string; label?: string }) {
  return (
    <Image
      src={logo}
      alt={label}
      // Small artwork served as it is: nothing for the image optimiser to gain.
      unoptimized
      className={cn('h-12 w-auto shrink-0 lg:h-14', className)}
    />
  )
}
