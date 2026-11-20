import { ImageResponse } from 'next/og'

import { AppIcon } from '@/components/blueprint/og'

const SIZES = new Set([192, 512])

/** App icons referenced by the web manifest (192 and 512 px). */
export async function GET(_request: Request, { params }: RouteContext<'/pwa-icon/[size]'>) {
  const size = Number((await params).size)
  if (!SIZES.has(size)) return new Response(null, { status: 404 })
  return new ImageResponse(<AppIcon size={size} />, {
    width: size,
    height: size,
    headers: { 'Cache-Control': 'public, max-age=86400, immutable' },
  })
}
