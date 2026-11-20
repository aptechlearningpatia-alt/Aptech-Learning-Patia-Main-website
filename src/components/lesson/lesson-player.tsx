'use client'

import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import {
  createContext,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

import { cn } from '@/lib/utils'
import { chapterAt, type LessonChapter, videoClock } from '@/modules/learning/rules'
import type { Playback } from '@/modules/learning/video/provider'

/** Why the player can't play (from the playback route's answer, or the media element). */
type Problem = 'paused' | 'expired' | 'signed_out' | 'none' | 'unavailable' | 'error'

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const
const STEP_SECONDS = 10
/** Ask for a new link this long before the current one runs out. */
const EXPIRY_MARGIN_MS = 5_000

type PlayerState = {
  videoRef: RefObject<HTMLVideoElement | null>
  frameRef: RefObject<HTMLElement | null>
  playback: Playback | null
  problem: Problem | null
  chapters: readonly LessonChapter[]
  time: number
  duration: number
  buffered: number
  playing: boolean
  muted: boolean
  speed: number
  /** Whether the page's own `<video>` plays the lesson, so chapters can seek. */
  seekable: boolean
  play: () => void
  pause: () => void
  seek: (seconds: number, play?: boolean) => void
  setSpeed: (speed: number) => void
  toggleMute: () => void
  events: {
    onTimeUpdate: () => void
    onPlay: () => void
    onPause: () => void
    onLoadedMetadata: () => void
    onProgress: () => void
    onVolumeChange: () => void
    onError: () => void
  }
}

const PlayerContext = createContext<PlayerState | null>(null)

function usePlayer(): PlayerState {
  const player = useContext(PlayerContext)
  if (!player) throw new Error('LessonPlayer parts need a LessonPlayerProvider')
  return player
}

const problemOf = (status: number, reason: unknown): Problem => {
  if (status === 401) return 'signed_out'
  if (reason === 'paused' || reason === 'expired') return reason
  if (status === 404) return 'none'
  if (status === 503) return 'unavailable'
  return 'error'
}

/**
 * Holds the lesson video's state for the player and the chapter list. The
 * first playback link comes from the page (issued after the access check);
 * when it runs out — before a play, or when the media element fails — a fresh
 * one is fetched from `playbackPath` and playback resumes where it was. A
 * refusal (paused, expired, signed out) stops the player with a message.
 */
export function LessonPlayerProvider({
  initial,
  playbackPath,
  chapters,
  durationSeconds,
  children,
}: {
  initial: Playback | null
  playbackPath: string
  chapters: readonly LessonChapter[]
  durationSeconds: number
  children: ReactNode
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const frameRef = useRef<HTMLElement | null>(null)
  const [playback, setPlayback] = useState(initial)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(durationSeconds)
  const [buffered, setBuffered] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [speed, setSpeedState] = useState(1)
  const resume = useRef<{ time: number; play: boolean } | null>(null)
  const refreshing = useRef(false)
  const lastRefresh = useRef(0)

  const refresh = useCallback(
    async (next: { time: number; play: boolean }) => {
      if (refreshing.current) return
      refreshing.current = true
      lastRefresh.current = Date.now()
      try {
        const res = await fetch(playbackPath, { cache: 'no-store' })
        const body: unknown = await res.json().catch(() => null)
        if (res.ok && body && typeof body === 'object' && 'src' in body) {
          resume.current = next
          setPlayback(body as Playback)
        } else {
          const reason = body && typeof body === 'object' && 'reason' in body ? body.reason : null
          setProblem(problemOf(res.status, reason))
          videoRef.current?.pause()
        }
      } catch {
        setProblem('error')
      } finally {
        refreshing.current = false
      }
    },
    [playbackPath],
  )

  const play = useCallback(() => {
    const video = videoRef.current
    if (!video || !playback) return
    if (Date.parse(playback.expiresAt) - EXPIRY_MARGIN_MS <= Date.now()) {
      void refresh({ time: video.currentTime, play: true })
      return
    }
    void video.play().catch(() => {})
  }, [playback, refresh])

  const pause = useCallback(() => videoRef.current?.pause(), [])

  const seek = useCallback(
    (seconds: number, andPlay = false) => {
      const video = videoRef.current
      if (!video) return
      const end = Number.isFinite(video.duration) ? video.duration : duration
      const to = Math.min(Math.max(seconds, 0), Math.max(end - 0.05, 0))
      video.currentTime = to
      setTime(to)
      if (andPlay) play()
    },
    [duration, play],
  )

  const setSpeed = useCallback((value: number) => {
    if (videoRef.current) videoRef.current.playbackRate = value
    setSpeedState(value)
  }, [])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (video) video.muted = !video.muted
  }, [])

  const events = useMemo(
    () => ({
      onTimeUpdate: () => setTime(videoRef.current?.currentTime ?? 0),
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onLoadedMetadata: () => {
        const video = videoRef.current
        if (!video) return
        if (Number.isFinite(video.duration) && video.duration > 0) setDuration(video.duration)
        video.playbackRate = speed
        const next = resume.current
        resume.current = null
        if (next) {
          video.currentTime = next.time
          if (next.play) void video.play().catch(() => {})
        }
      },
      onProgress: () => {
        const video = videoRef.current
        if (video?.buffered.length) setBuffered(video.buffered.end(video.buffered.length - 1))
      },
      onVolumeChange: () => setMuted(videoRef.current?.muted ?? false),
      onError: () => {
        const video = videoRef.current
        // A link that ran out fails the next range request: get a fresh one, once in a while.
        if (Date.now() - lastRefresh.current < 15_000) {
          setProblem('error')
          return
        }
        void refresh({ time: video?.currentTime ?? 0, play: !(video?.paused ?? true) })
      },
    }),
    [refresh, speed],
  )

  const value: PlayerState = {
    videoRef,
    frameRef,
    playback,
    problem,
    chapters,
    time,
    duration,
    buffered,
    playing,
    muted,
    speed,
    seekable: playback?.kind === 'file' && !problem,
    play,
    pause,
    seek,
    setSpeed,
    toggleMute,
    events,
  }
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
}

const subscribeFullscreen = (onChange: () => void) => {
  document.addEventListener('fullscreenchange', onChange)
  return () => document.removeEventListener('fullscreenchange', onChange)
}
const noSubscribe = () => () => {}

/** Spoken positions for the seek slider ("1 minute 5 seconds of 3 minutes"). */
function useSpoken() {
  const t = useTranslations('lesson.player')
  return (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds))
    return t('spoken', { minutes: Math.floor(s / 60), seconds: s % 60 }).trim()
  }
}

/** The board's control button: 40px, transparent on the black frame. */
const CONTROL =
  'inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[0.625rem] text-ink transition-colors duration-150 hover:bg-ink/15 @max-md:size-9'

/**
 * The lesson video (NX-Lesson board): the page's own `<video>` with the
 * board's controls — seek bar split by chapter, play, back / forward 10 s,
 * mute, time and chapter, speed menu, full screen — and no download, picture
 * in picture or "save video" menu. The viewer's name and student ID drift over
 * the picture as a watermark (it stays on in full screen: the whole frame goes
 * full screen, not the bare video). A Bunny Stream lesson plays in the host's
 * own player under the same watermark.
 */
export function LessonPlayer({
  watermark,
  problemLinks,
}: {
  /** The viewer's own name and student ID. */
  watermark: string
  /** Where the refusal messages lead: the learner's instalments (paused) and the log-in page. */
  problemLinks: { instalments: string | null; logIn: string }
}) {
  const t = useTranslations('lesson')
  const player = usePlayer()
  const { videoRef, frameRef, playback, problem, chapters, time, duration, playing } = player
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => !!frameRef.current && document.fullscreenElement === frameRef.current,
    () => false,
  )
  const canFullscreen = useSyncExternalStore(
    noSubscribe,
    () => document.fullscreenEnabled,
    () => false,
  )
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void frameRef.current?.requestFullscreen().catch(() => {})
  }
  const current = chapterAt(chapters, time)
  const file = playback?.kind === 'file' ? playback : null

  return (
    <section
      ref={frameRef}
      aria-label={t('player.label')}
      onContextMenu={(e) => e.preventDefault()}
      className="@container on-black relative aspect-video overflow-hidden rounded-xl border border-transparent bg-black text-ink select-none dark:border-rule [&:fullscreen]:aspect-auto [&:fullscreen]:rounded-none [&:fullscreen]:border-0"
    >
      {file ? (
        <>
          <video
            ref={videoRef}
            src={file.src}
            preload="metadata"
            playsInline
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            disableRemotePlayback
            className="absolute inset-0 size-full object-contain"
            {...player.events}
          />
          {/* The picture: a click plays or pauses (keyboard users have the buttons). */}
          <div
            aria-hidden
            onClick={() => (playing ? player.pause() : player.play())}
            className="absolute inset-0 cursor-pointer"
          />
        </>
      ) : playback ? (
        <iframe
          src={playback.src}
          title={t('player.label')}
          allow="encrypted-media"
          referrerPolicy="origin"
          className="absolute inset-0 size-full border-0"
        />
      ) : null}

      <span
        aria-hidden
        data-watermark
        className="lesson-watermark pointer-events-none absolute -rotate-[8deg] font-mono text-[max(0.6875rem,1.7cqw)] whitespace-nowrap text-ink/25"
      >
        {watermark}
      </span>

      {file && !playing && !problem && (
        <button
          type="button"
          onClick={player.play}
          className="absolute top-1/2 left-1/2 flex size-[clamp(3.5rem,11cqw,5.25rem)] -translate-x-1/2 -translate-y-[70%] cursor-pointer items-center justify-center rounded-full bg-yellow text-black shadow-float transition-transform duration-150 hover:scale-105"
        >
          <Play aria-hidden className="size-[40%] translate-x-[6%] fill-current" strokeWidth={0} />
          <span className="sr-only">{t('player.playVideo')}</span>
        </button>
      )}

      {problem && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/85 p-6">
          <p role="status" className="flex max-w-md flex-col items-center gap-3 text-center">
            <span className="font-semibold">{t(`problem.${problem}`)}</span>
            {problem === 'paused' && problemLinks.instalments && (
              <Link href={problemLinks.instalments} className="font-bold text-yellow underline">
                {t('problem.instalments')}
              </Link>
            )}
            {problem === 'signed_out' && (
              <Link href={problemLinks.logIn} className="font-bold text-yellow underline">
                {t('problem.logIn')}
              </Link>
            )}
          </p>
        </div>
      )}

      {file && (
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-b from-transparent to-black/90 to-60% px-3.5 pt-12 pb-2">
          <SeekBar />
          <div className="relative flex items-center gap-1 pt-1">
            <button
              type="button"
              onClick={playing ? player.pause : player.play}
              disabled={!!problem}
              className={CONTROL}
            >
              {playing ? (
                <Pause aria-hidden className="size-5 fill-current" strokeWidth={0} />
              ) : (
                <Play aria-hidden className="size-5 fill-current" strokeWidth={0} />
              )}
              <span className="sr-only">{playing ? t('player.pause') : t('player.play')}</span>
            </button>
            <button
              type="button"
              onClick={() => player.seek(time - STEP_SECONDS)}
              className={cn(CONTROL, '@max-[18rem]:hidden')}
            >
              <RotateCcw aria-hidden className="size-5" />
              <span className="sr-only">{t('player.back')}</span>
            </button>
            <button
              type="button"
              onClick={() => player.seek(time + STEP_SECONDS)}
              className={cn(CONTROL, '@max-[18rem]:hidden')}
            >
              <RotateCw aria-hidden className="size-5" />
              <span className="sr-only">{t('player.forward')}</span>
            </button>
            <button type="button" onClick={player.toggleMute} className={CONTROL}>
              {player.muted ? (
                <VolumeX aria-hidden className="size-5" />
              ) : (
                <Volume2 aria-hidden className="size-5" />
              )}
              <span className="sr-only">
                {player.muted ? t('player.unmute') : t('player.mute')}
              </span>
            </button>
            <span className="px-2 font-mono text-[0.8125rem] whitespace-nowrap tabular-nums @max-md:px-1 @max-md:text-xs">
              {videoClock(time)} / {videoClock(duration)}
            </span>
            {current >= 0 && (
              <span className="min-w-0 truncate text-sm text-ink/80 @max-xl:hidden">
                · {chapters[current]!.title}
              </span>
            )}
            <span className="ml-auto flex items-center gap-1">
              <SpeedMenu />
              {canFullscreen && (
                <button type="button" onClick={toggleFullscreen} className={CONTROL}>
                  {fullscreen ? (
                    <Minimize aria-hidden className="size-5" />
                  ) : (
                    <Maximize aria-hidden className="size-5" />
                  )}
                  <span className="sr-only">
                    {fullscreen ? t('player.exitFullscreen') : t('player.fullscreen')}
                  </span>
                </button>
              )}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

/** The seek slider: one segment per chapter (played part yellow, loaded part lighter), arrows step 5 s. */
function SeekBar() {
  const t = useTranslations('lesson.player')
  const spoken = useSpoken()
  const player = usePlayer()
  const { chapters, time, duration, buffered } = player
  const total = Math.max(duration, 0.001)
  const parts = chapters.length
    ? chapters.map((c, i) => ({
        title: c.title,
        start: c.startSeconds,
        end: chapters[i + 1]?.startSeconds ?? total,
      }))
    : [{ title: '', start: 0, end: total }]
  const current = chapterAt(chapters, time)
  const fill = (from: number, to: number, at: number) =>
    `${Math.min(Math.max((at - from) / Math.max(to - from, 0.001), 0), 1) * 100}%`
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return ((e.clientX - box.left) / Math.max(box.width, 1)) * total
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = {
      ArrowRight: 5,
      ArrowUp: 5,
      ArrowLeft: -5,
      ArrowDown: -5,
      PageUp: 30,
      PageDown: -30,
    }
    if (e.key in step) player.seek(time + step[e.key]!)
    else if (e.key === 'Home') player.seek(0)
    else if (e.key === 'End') player.seek(total)
    else return
    e.preventDefault()
  }
  const now = spoken(time)
  const all = spoken(total)

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t('seek')}
      aria-valuemin={0}
      aria-valuemax={Math.floor(total)}
      aria-valuenow={Math.floor(time)}
      aria-valuetext={
        current >= 0
          ? t('positionChapter', { now, total: all, chapter: chapters[current]!.title })
          : t('position', { now, total: all })
      }
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        player.seek(at(e))
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) player.seek(at(e))
      }}
      className="group relative h-[1.375rem] cursor-pointer touch-none rounded-sm"
    >
      <span className="absolute inset-x-0 top-1/2 flex h-[0.3125rem] -translate-y-1/2 gap-[3px] transition-[height] duration-100 group-hover:h-2">
        {parts.map((p, i) => (
          <span
            key={i}
            title={p.title || undefined}
            style={{ flexGrow: Math.max(p.end - p.start, 0.001) }}
            className="relative h-full basis-0 overflow-hidden rounded-[3px] bg-ink/20"
          >
            <span
              className="absolute inset-y-0 left-0 bg-ink/30"
              style={{ width: fill(p.start, p.end, buffered) }}
            />
            <span
              className="absolute inset-y-0 left-0 bg-yellow"
              style={{ width: fill(p.start, p.end, time) }}
            />
          </span>
        ))}
      </span>
      <span
        aria-hidden
        className="absolute top-1/2 size-[0.9375rem] -translate-1/2 rounded-full bg-yellow shadow-[0_0_0_3px_rgb(0_0_0/0.45)]"
        style={{ left: `${Math.min(time / total, 1) * 100}%` }}
      />
    </div>
  )
}

/** "1×": a menu of playback speeds (arrow keys move, Escape closes and returns focus). */
function SpeedMenu() {
  const t = useTranslations('lesson.player')
  const player = usePlayer()
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  const label = t('speedValue', { speed: player.speed })
  // Stable, so it runs only when the menu opens: focus goes to the chosen speed.
  const menuRef = useCallback((node: HTMLDivElement | null) => {
    menu.current = node
    node?.querySelector<HTMLButtonElement>('[aria-checked=true]')?.focus({ preventScroll: true })
  }, [])
  const items = () => [
    ...(menu.current?.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]') ?? []),
  ]
  const close = (focusButton: boolean) => {
    setOpen(false)
    if (focusButton) button.current?.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') close(true)
    else if (e.key === 'ArrowDown') list[(at + 1) % list.length]?.focus()
    else if (e.key === 'ArrowUp') list[(at - 1 + list.length) % list.length]?.focus()
    else if (e.key === 'Home') list[0]?.focus()
    else if (e.key === 'End') list[list.length - 1]?.focus()
    else if (e.key === 'Tab') return close(false)
    else return
    e.preventDefault()
  }

  return (
    <span className="relative @max-md:hidden">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className={cn(CONTROL, 'w-auto px-2.5 font-mono text-sm font-bold')}
      >
        <span aria-hidden>{label}</span>
        <span className="sr-only">{t('speed', { speed: label })}</span>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={id}
          role="menu"
          aria-label={t('speedMenu')}
          onKeyDown={onKeyDown}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
          }}
          className="absolute right-0 bottom-12 z-10 flex w-36 flex-col rounded-[0.875rem] border border-rule bg-paper-raised p-1.5 shadow-float"
        >
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              role="menuitemradio"
              aria-checked={player.speed === speed}
              tabIndex={-1}
              onClick={() => {
                player.setSpeed(speed)
                close(true)
              }}
              className="flex min-h-[2.375rem] cursor-pointer items-center justify-between rounded-[0.625rem] px-3 text-left text-sm hover:bg-ink/10 aria-checked:font-bold aria-checked:text-yellow"
            >
              {t('speedValue', { speed })}
            </button>
          ))}
        </div>
      )}
    </span>
  )
}

/** What other parts of the lesson page may know and do with the video. */
export type LessonVideo = {
  /** The page's own player plays the lesson, so it can jump to a moment. */
  seekable: boolean
  /** Where the video is, in seconds. */
  time: number
  /** Plays from `seconds`, bringing the player into view when it's above the viewport. */
  jump: (seconds: number) => void
}

/**
 * The lesson video for the rest of the page (M30 doubts: "Link to 12:48 in
 * the video", a doubt's "Play from 11:05"). Null outside a LessonPlayerProvider.
 */
export function useLessonVideo(): LessonVideo | null {
  const player = useContext(PlayerContext)
  if (!player) return null
  return {
    seekable: player.seekable,
    time: player.time,
    jump: (seconds) => {
      player.seek(seconds, true)
      const frame = player.frameRef.current
      if (frame && frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: 'nearest' })
    },
  }
}

/**
 * The lesson's chapters (board: time + title, the current one marked "you're
 * here"). With the page's own player they are buttons that jump there and
 * play, bringing the player into view; otherwise a plain list.
 */
export function ChapterList({ title }: { title: string }) {
  const t = useTranslations('lesson')
  const player = usePlayer()
  const { chapters, seekable } = player
  const current = chapterAt(chapters, player.time)
  if (!chapters.length) return null
  const row =
    'flex min-h-[2.875rem] w-full items-center gap-3.5 rounded-[0.875rem] border px-3.5 py-2 text-left text-[0.9375rem]'
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="font-display text-[1.1875rem] font-bold">{title}</h3>
      <ol className="flex flex-col gap-1.5">
        {chapters.map((c, i) => {
          const here = i === current
          const content = (
            <>
              <span className="w-11 shrink-0 font-mono text-xs text-ink-soft">
                {videoClock(c.startSeconds)}
              </span>
              <span className="flex-1 font-semibold">{c.title}</span>
              {here && (
                <span className="shrink-0 rounded-full bg-yellow px-2 py-0.5 font-mono text-xs text-black">
                  {t('chapterHere')}
                </span>
              )}
            </>
          )
          const look = cn(
            row,
            here ? 'border-yellow bg-saffron-wash' : 'border-transparent bg-paper',
          )
          return (
            <li key={i}>
              {seekable ? (
                <button
                  type="button"
                  aria-current={here ? 'true' : undefined}
                  onClick={() => {
                    player.seek(c.startSeconds, true)
                    const frame = player.frameRef.current
                    if (frame && frame.getBoundingClientRect().top < 0)
                      frame.scrollIntoView({ block: 'nearest' })
                  }}
                  className={cn(look, 'cursor-pointer hover:border-rule-strong')}
                >
                  {content}
                </button>
              ) : (
                <span aria-current={here ? 'true' : undefined} className={look}>
                  {content}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
