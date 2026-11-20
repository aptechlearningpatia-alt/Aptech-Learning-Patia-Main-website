'use client'

import { ChevronLeft, ChevronRight, FileText, Lock, Minus, Plus } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'
import type { NotePageLink } from '@/modules/learning/lesson-materials'

import { useSelectedLessonTab } from './lesson-tabs'

/** The board's zoom steps; at 100% a page is 38rem wide on every screen (the frame scrolls on phones, as on the board). */
const ZOOMS = [0.75, 0.9, 1, 1.15, 1.3, 1.5] as const
const DEFAULT_ZOOM = 2

/** Why a page couldn't be shown. */
type Problem = 'signed_out' | 'paused' | 'expired' | 'none' | 'error'

type View =
  | { status: 'idle' }
  | { status: 'loading'; number: number }
  | { status: 'ready'; page: NotePageLink; loaded: boolean }
  | { status: 'problem'; number: number; problem: Problem }

const TOOL =
  'inline-flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-[0.625rem] border border-rule bg-paper-raised px-2.5 text-sm font-semibold text-ink aria-disabled:cursor-default aria-disabled:opacity-40'

/**
 * The Notes tab (NX-Lesson board): one page at a time, as an image the server
 * watermarked for this viewer, behind a link issued per page that expires
 * within minutes (fetched from `path` when the page is shown, and again if it
 * ran out). Page and zoom controls; the left and right arrow keys turn pages
 * in the viewer. No download, no right-click save; screenshots can't be fully
 * prevented, which is why every page carries the viewer's name and ID.
 */
export function NotesViewer({
  path,
  pages,
  links,
}: {
  path: string
  pages: number
  links: { instalments: string | null; logIn: string }
}) {
  const t = useTranslations('lesson.notes')
  const active = useSelectedLessonTab() === 'notes'
  const [number, setNumber] = useState(1)
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const [view, setView] = useState<View>({ status: 'idle' })
  // One silent retry per page when its image fails (the link may have run out).
  const retried = useRef(new Set<string>())
  const request = useRef(0)
  const frame = useRef<HTMLDivElement>(null)

  /** Asks for page `n`'s link and shows it, unless a later request has been made since. */
  const load = useCallback(
    (n: number) => {
      const ticket = ++request.current
      return fetchPage(path, n).then((next) => {
        if (ticket === request.current) setView(next)
      })
    },
    [path],
  )

  // The first page loads when the tab is first opened (no link is issued for a tab nobody opens).
  useEffect(() => {
    if (!active || view.status !== 'idle') return
    const ticket = ++request.current
    void fetchPage(path, number).then((next) => {
      if (ticket === request.current) setView(next)
    })
  }, [active, view.status, path, number])

  const turn = (to: number) => {
    if (to < 1 || to > pages || to === number) return
    setNumber(to)
    setView({ status: 'loading', number: to })
    frame.current?.scrollTo({ top: 0, left: 0 })
    void load(to)
  }

  const onFrameKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const el = frame.current
    // Zoomed in past the frame's width, the arrows scroll the page sideways instead.
    if (el && el.scrollWidth > el.clientWidth + 1) return
    event.preventDefault()
    turn(event.key === 'ArrowRight' ? number + 1 : number - 1)
  }

  const scale = ZOOMS[zoom]
  const atFirst = number <= 1
  const atLast = number >= pages
  const ratio =
    view.status === 'ready' && view.page.width && view.page.height
      ? `${view.page.width} / ${view.page.height}`
      : '1216 / 1600'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-rule bg-paper p-2">
        <span className="flex min-w-0 items-center gap-2.5 py-1 pl-2 text-[0.9375rem] leading-[1.35] font-semibold max-sm:w-full">
          <FileText aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={2} />
          <span className="min-w-0">{t('toolbar')}</span>
        </span>
        <span role="group" aria-label={t('pages')} className="flex items-center gap-1.5">
          <button
            type="button"
            className={TOOL}
            aria-label={t('previous')}
            aria-disabled={atFirst}
            onClick={() => turn(number - 1)}
          >
            <ChevronLeft aria-hidden className="size-4" strokeWidth={2.4} />
          </button>
          <span aria-live="polite" className="min-w-24 text-center font-mono text-[0.8125rem]">
            {t('position', { page: number, count: pages })}
          </span>
          <button
            type="button"
            className={TOOL}
            aria-label={t('next')}
            aria-disabled={atLast}
            onClick={() => turn(number + 1)}
          >
            <ChevronRight aria-hidden className="size-4" strokeWidth={2.4} />
          </button>
        </span>
        <span role="group" aria-label={t('zoom')} className="flex items-center gap-1.5">
          <button
            type="button"
            className={TOOL}
            aria-label={t('zoomOut')}
            aria-disabled={zoom === 0}
            onClick={() => setZoom((z) => Math.max(0, z - 1))}
          >
            <Minus aria-hidden className="size-4" strokeWidth={2.4} />
          </button>
          <span aria-live="polite" className="min-w-12 text-center font-mono text-[0.8125rem]">
            {t('zoomValue', { percent: Math.round(scale * 100) })}
          </span>
          <button
            type="button"
            className={TOOL}
            aria-label={t('zoomIn')}
            aria-disabled={zoom === ZOOMS.length - 1}
            onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
          >
            <Plus aria-hidden className="size-4" strokeWidth={2.4} />
          </button>
          <button
            type="button"
            className={TOOL}
            aria-label={t('resetLabel')}
            onClick={() => setZoom(DEFAULT_ZOOM)}
          >
            {t('reset')}
          </button>
        </span>
      </div>

      <div
        ref={frame}
        role="region"
        tabIndex={0}
        aria-label={t('viewer', { page: number, count: pages })}
        aria-describedby="lesson-notes-keys"
        onKeyDown={onFrameKey}
        onContextMenu={(event) => event.preventDefault()}
        className="relative max-h-[min(40rem,75svh)] overflow-auto rounded-[1.125rem] border border-rule bg-paper-sunken p-7 select-none [-webkit-touch-callout:none] max-sm:p-3"
      >
        <span id="lesson-notes-keys" className="sr-only">
          {t('keys')}
        </span>
        <div
          className="relative mx-auto overflow-hidden rounded-lg bg-paper-raised shadow-lift"
          style={{ width: `${38 * scale}rem`, aspectRatio: ratio }}
        >
          {view.status === 'ready' && (
            // eslint-disable-next-line @next/next/no-img-element -- a private, per-viewer image that must never be cached or optimised
            <img
              key={view.page.src}
              src={view.page.src}
              alt={view.page.text ?? t('pageAlt', { page: view.page.number, count: view.page.of })}
              width={view.page.width ?? undefined}
              height={view.page.height ?? undefined}
              draggable={false}
              referrerPolicy="no-referrer"
              onDragStart={(event) => event.preventDefault()}
              onLoad={() => setView((v) => (v.status === 'ready' ? { ...v, loaded: true } : v))}
              onError={() => {
                if (!retried.current.has(view.page.src)) {
                  retried.current.add(view.page.src)
                  void load(view.page.number)
                } else setView({ status: 'problem', number: view.page.number, problem: 'error' })
              }}
              className={cn(
                // Dark theme: the page is shown dark, like the board (text light, washes kept in hue).
                'pointer-events-none block h-auto w-full transition-opacity duration-200 motion-reduce:transition-none dark:[filter:invert(0.92)_hue-rotate(180deg)]',
                view.loaded ? 'opacity-100' : 'opacity-0',
              )}
            />
          )}
          {(view.status === 'idle' ||
            view.status === 'loading' ||
            (view.status === 'ready' && !view.loaded)) && (
            <p
              role="status"
              className="absolute inset-0 flex items-center justify-center p-6 text-sm text-ink-soft"
            >
              {t('loading', { page: number })}
            </p>
          )}
          {view.status === 'problem' && (
            <NotesProblem
              problem={view.problem}
              links={links}
              onRetry={() => {
                setView({ status: 'loading', number })
                void load(number)
              }}
            />
          )}
        </div>
      </div>
      <p className="flex items-center gap-2 text-[0.8125rem] text-ink-soft">
        <Lock aria-hidden className="size-3.5" strokeWidth={2} />
        {t('only')}
      </p>
    </div>
  )
}

/** One page's link from the notes route, as the viewer's next state. */
async function fetchPage(path: string, n: number): Promise<View> {
  try {
    const response = await fetch(`${path}?page=${n}`, { cache: 'no-store' })
    if (!response.ok) {
      const { reason } = (await response.json().catch(() => ({}))) as { reason?: string }
      const problem: Problem =
        reason === 'signed_out' || reason === 'paused' || reason === 'expired'
          ? reason
          : response.status === 404
            ? 'none'
            : 'error'
      return { status: 'problem', number: n, problem }
    }
    return { status: 'ready', page: (await response.json()) as NotePageLink, loaded: false }
  } catch {
    return { status: 'problem', number: n, problem: 'error' }
  }
}

function NotesProblem({
  problem,
  links,
  onRetry,
}: {
  problem: Problem
  links: { instalments: string | null; logIn: string }
  onRetry: () => void
}) {
  const t = useTranslations('lesson.notes.problem')
  const action: ReactNode =
    problem === 'paused' && links.instalments ? (
      <Link href={links.instalments} className="font-semibold underline underline-offset-4">
        {t('instalments')}
      </Link>
    ) : problem === 'signed_out' ? (
      <Link href={links.logIn} className="font-semibold underline underline-offset-4">
        {t('logIn')}
      </Link>
    ) : problem === 'error' ? (
      <button
        type="button"
        onClick={onRetry}
        className="cursor-pointer font-semibold underline underline-offset-4"
      >
        {t('retry')}
      </button>
    ) : null
  return (
    <div
      role="alert"
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-ink"
    >
      <p>{t(problem)}</p>
      {action}
    </div>
  )
}
