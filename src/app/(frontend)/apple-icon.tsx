import { ImageResponse } from 'next/og'

import { AppIcon } from '@/components/blueprint/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

/** Home-screen icon on iOS. */
export default function AppleIcon() {
  return new ImageResponse(<AppIcon size={180} />, size)
}
