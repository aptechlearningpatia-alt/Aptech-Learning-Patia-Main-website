import Image from 'next/image'

import { BrandMark } from '@/components/blueprint/brand-mark'
import { imageRef } from '@/lib/media'
import type { Media } from '@/payload-types'

/**
 * The institute's logo, which carries its name: the image uploaded in Site
 * settings (D141), else the built-in logo. `name` is its text for screen
 * readers.
 */
export function BrandLogo({
  logo,
  name,
}: {
  logo: number | Media | null | undefined
  name: string
}) {
  const image = imageRef(logo)
  if (!image) return <BrandMark label={name} />
  return (
    <Image
      src={image.url}
      alt={name}
      width={image.width ?? 360}
      height={image.height ?? 140}
      className="h-12 w-auto shrink-0 object-contain lg:h-14"
    />
  )
}
