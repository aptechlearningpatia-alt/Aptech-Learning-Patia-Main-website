import type { VideoProviderName } from '../rules'
import { bunnyProvider } from './bunny'
import { localProvider } from './local'

/** Which video a lesson plays, as its provider knows it. */
export type VideoRef =
  | {
      provider: 'local'
      /** Object storage key of the private file (`<prefix>/<filename>`). */
      key: string
      mimeType: string
    }
  | { provider: 'bunny'; videoId: string }

/**
 * How the lesson page plays a video: a file the page's own `<video>` element
 * streams (local), or the host's player in an iframe (Bunny Stream). Either
 * link is signed and stops working at `expiresAt`; nothing permanent or
 * public is ever handed out.
 */
export type Playback =
  | { kind: 'file'; src: string; mimeType: string; expiresAt: string }
  | { kind: 'embed'; src: string; expiresAt: string }

/** One video host. Implementations never run without an access check before them. */
export interface VideoProvider<R extends VideoRef = VideoRef> {
  readonly name: VideoProviderName
  /** Whether this site is set up to play this host's videos (Bunny needs its env). */
  available(): boolean
  /** A signed playback link for `ref`, valid from `now` for `expiresSeconds`. */
  playback(ref: R, options: { now: Date; expiresSeconds: number }): Promise<Playback>
}

/** Plays `ref` with its own provider. Throws when that provider isn't set up here. */
export function playbackFor(
  ref: VideoRef,
  options: { now: Date; expiresSeconds: number },
): Promise<Playback> {
  if (ref.provider === 'bunny') return bunnyProvider.playback(ref, options)
  return localProvider.playback(ref, options)
}

/** Whether a provider can play videos on this site. */
export function providerAvailable(name: VideoProviderName): boolean {
  return (name === 'bunny' ? bunnyProvider : localProvider).available()
}
