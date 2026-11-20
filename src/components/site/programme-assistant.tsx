'use client'

import { ArrowRight, Sparkle, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react'

import { cn } from '@/lib/utils'
import { type AssistantMessage, matchQuestion } from '@/modules/catalog/assistant'
import type { SubjectTone } from '@/modules/catalog/tones'

/** A shortcut under the conversation (a link on the page), coloured by what it leads to. */
export type AssistantQuickLink = {
  href: string
  label: string
  tone: 'plain' | 'yellow' | 'whatsapp'
}

const QUICK_TONE: Record<AssistantQuickLink['tone'], string> = {
  plain: 'bg-ink/7 text-ink',
  yellow: 'bg-yellow/18 text-yellow',
  whatsapp: 'bg-whatsapp/16 text-whatsapp',
}

/**
 * The panel's accent: the icon, the visitor's bubbles, the send button and the
 * line under the title. Yellow on the home page; the programme's colour on a
 * programme page (with `data-tone` on the panel, which is a black band).
 */
const ACCENT = {
  yellow: {
    icon: 'bg-yellow text-black',
    visitor: 'bg-yellow text-black',
    send: 'bg-yellow text-black',
    subtitle: 'text-yellow',
  },
  tone: {
    icon: 'bg-tone text-tone-ink',
    visitor: 'bg-tone text-tone-ink',
    send: 'bg-tone text-tone-ink',
    subtitle: 'text-ink-soft',
  },
} as const

/** A scripted conversation with the Programme Assistant, shared by a page's sections. */
export type AssistantConversation<Q extends string, A> = {
  open: boolean
  /** Opens or closes the panel; opening with `opener` records where focus returns when it is dismissed. */
  setOpen: (open: boolean, opener?: HTMLElement | null) => void
  /** Opens the panel from a control on the page and moves focus into it; dismissing it returns focus to `opener`. */
  openPanel: (opener: HTMLElement | null) => void
  /** The control that last opened the panel: focus goes back there when it is dismissed. */
  opener: RefObject<HTMLElement | null>
  /** Bumped whenever something outside the panel opens it or asks it a question, so the panel takes focus. */
  focusRequest: number
  messages: AssistantMessage<Q, A>[]
  /**
   * Adds the visitor's question (its visible text) and the answer, and opens
   * the panel. With `opener` (a control on the page) focus moves to
   * the panel and returns to that control when it is dismissed; the panel's
   * own chips and input pass none.
   */
  ask: (question: Q | null, text: string, opener?: HTMLElement | null) => void
}

/**
 * A scripted conversation (D63, D101): it starts with `greeting`; each
 * question adds the visitor's line and `answer(question, text)` — `question`
 * is the suggestion it matched, else null and the answer reads `text`. The
 * home page, programme pages and the site-wide assistant each keep one, so
 * buttons anywhere on the page can ask the assistant something.
 */
export function useAssistantConversation<Q extends string, A>(
  greeting: A,
  answer: (question: Q | null, text: string) => A,
): AssistantConversation<Q, A> {
  const [open, setOpenState] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const [messages, setMessages] = useState<AssistantMessage<Q, A>[]>(() => [
    { id: 0, from: 'assistant', answer: greeting },
  ])
  const nextId = useRef(1)
  const opener = useRef<HTMLElement | null>(null)

  const setOpen = useCallback((next: boolean, from?: HTMLElement | null) => {
    if (next && from !== undefined) opener.current = from
    setOpenState(next)
  }, [])
  const openPanel = useCallback((from: HTMLElement | null) => {
    opener.current = from
    setOpenState(true)
    setFocusRequest((n) => n + 1)
  }, [])
  const ask = useCallback(
    (question: Q | null, text: string, from?: HTMLElement | null) => {
      const id = nextId.current
      nextId.current += 2
      const reply = answer(question, text)
      setMessages((list) => [
        ...list,
        { id, from: 'visitor', text, question },
        { id: id + 1, from: 'assistant', answer: reply },
      ])
      setOpenState(true)
      if (from) {
        opener.current = from
        setFocusRequest((n) => n + 1)
      }
    },
    [answer],
  )

  return useMemo(
    () => ({ open, setOpen, openPanel, opener, focusRequest, messages, ask }),
    [open, setOpen, openPanel, focusRequest, messages, ask],
  )
}

/**
 * The Programme Assistant panel: a scripted demo (D63), labelled as such,
 * that answers a few suggested questions from the page's programme data. A
 * non-modal dialog: the page stays usable around it. It takes focus when it
 * opens; Escape or the close button closes it and focus goes back to what
 * opened it. So that it never hides the element in focus, Escape also closes
 * it while focus is on the page, and so does moving keyboard focus out of it.
 * New lines are announced (a polite log) and scrolled into view. It fits
 * between the header and the floating buttons on any screen: the
 * conversation shrinks first, then everything between the title and the
 * question box scrolls. Always in the page (hidden when closed), so the
 * conversation stays. The home page and programme pages each pass their own
 * questions, answers and wording.
 */
export function ProgrammeAssistant<Q extends string, A>({
  id,
  open,
  focusRequest,
  messages,
  suggestions,
  questionLabels,
  quickLinks,
  onAsk,
  onClose,
  toggle,
  copy,
  renderAnswer,
  accent = 'yellow',
  tone,
}: {
  id: string
  open: boolean
  /** Changes when something on the page asks a question, so the panel takes focus again. */
  focusRequest: number
  messages: AssistantMessage<Q, A>[]
  suggestions: { question: Q; label: string }[]
  /** Every question's label, so a typed question that matches one gets its scripted answer. */
  questionLabels: Record<Q, string>
  quickLinks: AssistantQuickLink[]
  onAsk: (question: Q | null, text: string) => void
  /**
   * Closes the panel. `restoreFocus` is true when the visitor dismissed it from
   * inside (Escape or the close button), so focus goes back to what opened it.
   */
  onClose: (restoreFocus: boolean) => void
  /** The button that opens and closes the panel: focus moving there leaves it open. */
  toggle: RefObject<HTMLElement | null>
  /** Page-specific text: the line under the title and the question box's placeholder. */
  copy: { subtitle: string; placeholder: string }
  /** One scripted answer as text from the page's message catalog. */
  renderAnswer: (answer: A) => ReactNode
  /** Colour of the icon, the visitor's bubbles and the send button: yellow (home) or the programme's colour. */
  accent?: keyof typeof ACCENT
  /** The programme's colour for `accent="tone"`. */
  tone?: SubjectTone
}) {
  const t = useTranslations('assistant')
  const colours = ACCENT[accent]
  const [draft, setDraft] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const chips = useRef<HTMLUListElement>(null)
  const input = useRef<HTMLInputElement>(null)
  /** Position of the chip that was just used, so focus can stay in the list. */
  const usedChip = useRef<number | null>(null)

  useEffect(() => {
    if (open) panel.current?.focus()
  }, [open, focusRequest])

  useEffect(() => {
    const el = log.current
    if (!open || !el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' })
  }, [messages, open])

  useEffect(() => {
    const index = usedChip.current
    if (index === null) return
    usedChip.current = null
    const buttons = chips.current?.querySelectorAll<HTMLButtonElement>('button')
    const next = buttons?.length ? buttons[Math.min(index, buttons.length - 1)] : input.current
    next?.focus()
  }, [suggestions])

  // Whether the last thing the visitor did was press or tap (rather than type):
  // focus that follows a click leaves the panel open.
  const pointer = useRef(false)
  const onDocumentKey = useEffectEvent((event: KeyboardEvent) => {
    pointer.current = false
    if (event.key !== 'Escape' || event.defaultPrevented) return
    onClose(!!panel.current?.contains(document.activeElement))
  })
  const onDocumentFocus = useEffectEvent((event: FocusEvent) => {
    const target = event.target
    if (pointer.current || !(target instanceof Node)) return
    if (panel.current?.contains(target) || toggle.current?.contains(target)) return
    onClose(false)
  })
  useEffect(() => {
    if (!open) return
    const onPointer = () => {
      pointer.current = true
    }
    const onKey = (event: KeyboardEvent) => onDocumentKey(event)
    const onFocus = (event: FocusEvent) => onDocumentFocus(event)
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open])

  return (
    <div
      ref={panel}
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-note`}
      tabIndex={-1}
      hidden={!open}
      data-tone={tone}
      // At most the room between the sticky header (65px, 77px from lg) and the
      // floating buttons below it (76px, 88px from sm), less a small margin; a
      // page with another header sets --assistant-clear on the buttons' wrapper.
      className="on-black pointer-events-auto flex max-h-[min(37.5rem,calc(100dvh-var(--assistant-clear,9.5rem)))] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-rule bg-paper shadow-float sm:max-h-[min(37.5rem,calc(100dvh-var(--assistant-clear,10.25rem)))] lg:max-h-[min(37.5rem,calc(100dvh-var(--assistant-clear,11rem)))]"
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-rule py-3.5 pr-4 pl-[1.125rem]">
        <span
          aria-hidden
          className={cn(
            'flex size-[2.375rem] shrink-0 items-center justify-center rounded-[0.75rem]',
            colours.icon,
          )}
        >
          <Sparkle fill={accent === 'yellow' ? 'currentColor' : 'none'} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="font-sans text-base font-bold tracking-normal">
            {t('title')}
          </h2>
          <p id={`${id}-note`} className={cn('annot text-xs', colours.subtitle)}>
            {copy.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onClose(true)}
          aria-label={t('close')}
          className="flex size-10 shrink-0 items-center justify-center rounded-[0.75rem] border border-rule hover:bg-ink/8"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      {/* Scrolls as a whole only when even a short conversation doesn't fit (short or landscape screens). */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/* Focusable, so it can be scrolled from the keyboard; the ring sits inside (the box around clips it). */}
        <div
          ref={log}
          role="log"
          aria-labelledby={`${id}-title`}
          tabIndex={0}
          className="flex min-h-32 flex-1 flex-col gap-2.5 overflow-y-auto p-4 focus-visible:-outline-offset-3"
        >
          {messages.map((message) =>
            message.from === 'visitor' ? (
              <div
                key={message.id}
                className={cn(
                  'max-w-[86%] self-end rounded-[1.125rem_1.125rem_0.25rem_1.125rem] px-3.5 py-[0.6875rem] text-sm leading-[1.55] motion-safe:animate-[rise_280ms_var(--ease-out-quint)_both]',
                  colours.visitor,
                )}
              >
                <span className="sr-only">{t('you')} </span>
                {message.text}
              </div>
            ) : (
              <div
                key={message.id}
                className="max-w-[90%] self-start rounded-[1.125rem_1.125rem_1.125rem_0.25rem] bg-paper-sunken px-3.5 py-[0.6875rem] text-sm leading-[1.55] text-ink motion-safe:animate-[rise_360ms_var(--ease-out-quint)_120ms_both]"
              >
                <span className="sr-only">{t('bot')} </span>
                {renderAnswer(message.answer)}
              </div>
            ),
          )}
        </div>

        {suggestions.length > 0 && (
          <ul
            ref={chips}
            aria-label={t('suggestionsLabel')}
            className="flex shrink-0 flex-wrap gap-1.5 px-4 pb-3"
          >
            {suggestions.map((suggestion, index) => (
              <li key={suggestion.question}>
                <button
                  type="button"
                  onClick={() => {
                    usedChip.current = index
                    onAsk(suggestion.question, suggestion.label)
                  }}
                  className="min-h-[2.125rem] rounded-full border border-rule bg-ink/5 px-3 text-[0.8125rem] text-ink hover:bg-ink/10"
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        )}

        <ul aria-label={t('quickLabel')} className="flex shrink-0 flex-wrap gap-1.5 px-4 pb-3">
          {quickLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={() => onClose(false)}
                className={cn(
                  'inline-block rounded-[0.625rem] px-[0.6875rem] py-[0.4375rem] text-[0.8125rem] hover:underline',
                  QUICK_TONE[link.tone],
                )}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          const text = draft.trim()
          if (!text) return
          onAsk(matchQuestion(text, questionLabels), text)
          setDraft('')
        }}
        className="flex shrink-0 gap-2 border-t border-rule px-4 pt-3 pb-4"
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          {t('inputLabel')}
        </label>
        <input
          ref={input}
          id={`${id}-input`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={copy.placeholder}
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-paper-raised px-3.5 text-base text-ink placeholder:text-ink-soft sm:text-sm"
        />
        <button
          type="submit"
          aria-label={t('send')}
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-md',
            colours.send,
          )}
        >
          <ArrowRight aria-hidden className="size-5" />
        </button>
      </form>
    </div>
  )
}
