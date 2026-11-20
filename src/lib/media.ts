import type { Media } from '@/payload-types'

/** An uploaded image as plain data: where it is served and its size when known. */
export type ImageRef = { url: string; width: number | null; height: number | null }

/**
 * A populated upload as a plain image reference; null for missing or
 * unpopulated (id-only) uploads. Payload gives absolute URLs (server URL +
 * /api/media/file/…); the path is kept so next/image treats the file as
 * local. Anything that isn't served from this site's media route is ignored.
 */
export function imageRef(value: number | Media | null | undefined): ImageRef | null {
  if (!value || typeof value !== 'object' || !value.url) return null
  let path = value.url
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path)
      path = `${url.pathname}${url.search}`
    } catch {
      return null
    }
  }
  if (!path.startsWith('/api/media/')) return null
  return { url: path, width: value.width ?? null, height: value.height ?? null }
}
