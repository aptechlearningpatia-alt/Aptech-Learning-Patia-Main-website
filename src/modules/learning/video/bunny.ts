import { createHash } from 'node:crypto'

import { env } from '@/lib/env'

import { BUNNY_VIDEO_ID } from '../rules'
import type { VideoProvider, VideoRef } from './provider'

/**
 * Bunny Stream's embed token: SHA-256 (hex) of the library's token
 * authentication key, the video id and the expiry (Unix seconds). Bunny
 * refuses the embed once `expires` has passed.
 */
export function bunnyEmbedToken(key: string, videoId: string, expires: number): string {
  return createHash('sha256').update(`${key}${videoId}${expires}`).digest('hex')
}

/**
 * Production host (default choice, owner to confirm): Bunny Stream's player
 * in an iframe, with token-authenticated embed links that expire. Configured
 * only through env (BUNNY_STREAM_LIBRARY_ID + BUNNY_STREAM_TOKEN_KEY); the key
 * never leaves the server. Turn on embed token authentication (and the
 * allowed-referrer list) in the Bunny library so unsigned links don't play.
 */
export const bunnyProvider: VideoProvider<Extract<VideoRef, { provider: 'bunny' }>> = {
  name: 'bunny',
  available: () => !!(env.BUNNY_STREAM_LIBRARY_ID && env.BUNNY_STREAM_TOKEN_KEY),
  async playback(ref, { now, expiresSeconds }) {
    const library = env.BUNNY_STREAM_LIBRARY_ID
    const key = env.BUNNY_STREAM_TOKEN_KEY
    if (!library || !key) throw new Error('Bunny Stream is not configured on this site.')
    if (!BUNNY_VIDEO_ID.test(ref.videoId)) throw new Error('Not a Bunny Stream video id.')
    const expires = Math.floor(now.getTime() / 1000) + expiresSeconds
    const url = new URL(
      `${env.BUNNY_STREAM_EMBED_URL.replace(/\/$/, '')}/${library}/${ref.videoId}`,
    )
    url.searchParams.set('token', bunnyEmbedToken(key, ref.videoId, expires))
    url.searchParams.set('expires', String(expires))
    url.searchParams.set('autoplay', 'false')
    url.searchParams.set('preload', 'true')
    url.searchParams.set('responsive', 'true')
    return { kind: 'embed', src: url.toString(), expiresAt: new Date(expires * 1000).toISOString() }
  },
}
