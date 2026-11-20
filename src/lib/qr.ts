import { encode } from 'uqr'

/**
 * A QR code (error correction M, no quiet zone — the caller's padding is the
 * quiet zone) as one SVG path of its dark modules, each row's runs merged,
 * plus its width in modules. Used for the ID card on screen and in its PDF.
 */
export function qrPath(text: string): { size: number; path: string } {
  const { size, data } = encode(text, { ecc: 'M', border: 0 })
  let path = ''
  data.forEach((row, y) => {
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue
      let run = 1
      while (x + run < size && row[x + run]) run++
      path += `M${x} ${y}h${run}v1h-${run}z`
      x += run - 1
    }
  })
  return { size, path }
}
