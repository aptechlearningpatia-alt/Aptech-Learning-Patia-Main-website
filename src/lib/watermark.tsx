import { ImageResponse } from 'next/og'
import type { ReactElement } from 'react'
import sharp from 'sharp'

import { HEX } from '@/components/blueprint/palette'

/**
 * Burns a viewer's mark into an image on the server (protected lesson notes,
 * M30): `stamp` repeats diagonally across the whole page (the NX-Lesson
 * board's mark: large, faint, two per row, rows staggered) and a strip with
 * `footer` (left, right) is added below it. The text is drawn by next/og
 * (Satori, which bundles its font, so it renders the same on any host) and
 * merged into the image with sharp. Returns WebP bytes.
 */
export async function watermarkImage(
  image: Buffer,
  { stamp, footer }: { stamp: string; footer: [string, string] },
): Promise<Buffer> {
  const { data, info } = await sharp(image, { failOn: 'error' })
    .rotate()
    .toBuffer({ resolveWithObject: true })
  const width = info.width
  // The board's stamp: 1.2em on a 38em page (≈ width / 32), turned 32°, two per row, rows staggered.
  const size = Math.max(10, Math.round(width / 32))
  const small = Math.max(10, Math.round(width / 48))
  const turn = (32 * Math.PI) / 180
  const textWidth = stamp.length * size * 0.56
  const offset = Math.round(width * 0.05)
  const tileWidth = Math.ceil(
    Math.max(width * 0.52, textWidth * Math.cos(turn) + size * 2 + offset * 2),
  )
  const rowHeight = Math.ceil(Math.max(width * 0.316, textWidth * Math.sin(turn) + size * 3))
  const stripHeight = Math.round(small * 2.8)
  const row = (shift: number) => (
    <div
      style={{
        width: '100%',
        height: rowHeight,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        paddingLeft: shift > 0 ? shift * 2 : 0,
        paddingRight: shift < 0 ? -shift * 2 : 0,
      }}
    >
      <div
        style={{
          display: 'flex',
          transform: 'rotate(-32deg)',
          fontSize: size,
          color: HEX.ink,
          opacity: 0.09,
          whiteSpace: 'nowrap',
        }}
      >
        {stamp}
      </div>
    </div>
  )

  const [tile, strip] = await Promise.all([
    render(
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
        {row(-offset)}
        {row(offset)}
      </div>,
      tileWidth,
      rowHeight * 2,
    ),
    render(
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: `0 ${small * 2}px`,
          backgroundColor: HEX.paperRaised,
          borderTop: `2px solid ${HEX.rule}`,
          color: HEX.inkSoft,
          fontSize: Math.round(small * 0.8),
        }}
      >
        <span>{footer[0]}</span>
        <span>{footer[1]}</span>
      </div>,
      width,
      stripHeight,
    ),
  ])

  const page = await sharp(data)
    .extend({ bottom: stripHeight, background: HEX.paperRaised })
    .toBuffer()
  return sharp(page)
    .composite([
      { input: tile, tile: true, gravity: 'northwest' },
      { input: strip, gravity: 'south' },
    ])
    .webp({ quality: 82 })
    .toBuffer()
}

async function render(element: ReactElement, width: number, height: number): Promise<Buffer> {
  const response = new ImageResponse(element, { width, height })
  return Buffer.from(await response.arrayBuffer())
}
