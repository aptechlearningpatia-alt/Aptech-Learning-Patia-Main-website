import { signedFileUrl } from '@/lib/storage'

import type { VideoProvider, VideoRef } from './provider'

/**
 * Development and tests (and any site without a video host): the file sits in
 * the private bucket and plays through a short-lived signed link, never a
 * public or permanent one.
 */
export const localProvider: VideoProvider<Extract<VideoRef, { provider: 'local' }>> = {
  name: 'local',
  available: () => true,
  async playback(ref, { now, expiresSeconds }) {
    const src = await signedFileUrl(ref.key, { expiresSeconds, now })
    return {
      kind: 'file',
      src,
      mimeType: ref.mimeType,
      expiresAt: new Date(now.getTime() + expiresSeconds * 1000).toISOString(),
    }
  },
}
