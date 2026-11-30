import Image from 'next/image'

import { BrandMark } from '@/components/blueprint/brand-mark'
import { imageRef } from '@/lib/media'
import type { Media } from '@/payload-types'

/**
 * The logo before the institute's name: the image uploaded in Site settings
 * (D141), else the built-in mark. Decorative, as the name always follows it.
 */
export function BrandLogo({ logo }: { logo: number | Media | null | undefined }) {
  const image = imageRef(logo)
  if (!image) return <BrandMark />
  return (
    <Image
      src={image.url}
      alt=""
      width={32}
      height={32}
      className="size-8 shrink-0 rounded-md object-contain"
    />
  )
}
