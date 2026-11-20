'use client'

import { MessageSquare, Phone, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useRef } from 'react'

import { HomeAnswerText } from '@/components/home/assistant-answer'
import {
  ASSISTANT_QUESTIONS,
  type AssistantAnswer,
  type AssistantContext,
  type AssistantQuestion,
  CAREER_QUESTIONS,
  siteAnswer,
} from '@/modules/catalog/assistant'

import { contactLinks } from './contact-links'
import {
  type AssistantQuickLink,
  ProgrammeAssistant,
  useAssistantConversation,
} from './programme-assistant'
import { useSiteContact } from './site-contact'

const PILL =
  'flex items-center justify-center gap-2 rounded-full px-5 font-semibold no-underline transition-transform duration-150 motion-safe:hover:-translate-y-0.5'

const GREETING: AssistantAnswer = { kind: 'greeting' }

/** How many suggested questions the assistant offers at a time. */
const SUGGESTIONS = 4

/** The suggestions a page starts with: career questions first on the career services page. */
function questionsFor(pathname: string): readonly AssistantQuestion[] {
  if (pathname.startsWith('/career-services')) {
    return [
      ...CAREER_QUESTIONS,
      ...ASSISTANT_QUESTIONS.filter((q) => !CAREER_QUESTIONS.includes(q as never)),
    ]
  }
  return ASSISTANT_QUESTIONS
}

/**
 * The floating actions on every public page (D138): "Ask a question" (the
 * scripted assistant, whose answers follow the page) above "Talk to Advisor"
 * (the call-back dialog, D133). On phones a bottom bar holds "Reserve a seat"
 * and "Talk to Advisor", with "Ask a question" floating above it. It lives in
 * the layout, so a conversation carries on as the visitor moves between pages.
 */
export function SiteFloating({ assistant }: { assistant: AssistantContext }) {
  const t = useTranslations('home.assistant')
  const ta = useTranslations('assistant')
  const tq = useTranslations('assistant.questions')
  const tn = useTranslations('nav')
  const ts = useTranslations('seatClaim')
  const pathname = usePathname()
  const { communityUrl, programme } = useSiteContact()
  // On a programme page the answers are about that programme.
  const programmeSlug = programme?.href.split('/').pop() ?? null
  const askButton = useRef<HTMLButtonElement>(null)
  const hasProgrammes = assistant.programmes.length > 0

  const answer = useCallback(
    (question: AssistantQuestion | null, text: string) =>
      siteAnswer(question, text, assistant, programmeSlug),
    [assistant, programmeSlug],
  )
  const { open, setOpen, opener, focusRequest, messages, ask } = useAssistantConversation(
    GREETING,
    answer,
  )

  const close = (restoreFocus: boolean) => {
    setOpen(false)
    if (!restoreFocus) return
    const back = opener.current
    ;(back?.isConnected ? back : askButton.current)?.focus()
  }

  const questions = questionsFor(pathname)
  const labels = Object.fromEntries(questions.map((q) => [q, tq(q)])) as Record<
    AssistantQuestion,
    string
  >
  const asked = new Set(
    messages.flatMap((m) => (m.from === 'visitor' && m.question ? [m.question] : [])),
  )
  const suggestions = questions
    .filter((q) => !asked.has(q))
    .slice(0, SUGGESTIONS)
    .map((question) => ({ question, label: labels[question] }))
  const quickLinks: AssistantQuickLink[] = [
    { href: '/programmes', label: t('quick.programmes'), tone: 'plain' },
    { href: contactLinks.advisor(), label: t('quick.advisor'), tone: 'yellow' },
    ...(communityUrl
      ? [{ href: communityUrl, label: t('quick.community'), tone: 'whatsapp' as const }]
      : []),
  ]

  return (
    <>
      <div
        data-floating="site"
        className="pointer-events-none fixed right-4 bottom-[4.75rem] z-30 flex flex-col items-end gap-3 sm:right-6 sm:bottom-6"
      >
        {hasProgrammes && (
          <ProgrammeAssistant
            id="site-assistant"
            open={open}
            focusRequest={focusRequest}
            messages={messages}
            suggestions={suggestions}
            questionLabels={labels}
            quickLinks={quickLinks}
            onAsk={(question, text) => ask(question, text)}
            onClose={close}
            toggle={askButton}
            copy={{ subtitle: t('subtitle'), placeholder: t('placeholder') }}
            renderAnswer={(reply) => (
              <HomeAnswerText answer={reply} place={programme ? 'programme' : 'site'} />
            )}
            accent="yellow"
          />
        )}
        {hasProgrammes && (
          <button
            ref={askButton}
            type="button"
            aria-expanded={open}
            aria-controls="site-assistant"
            onClick={() => (open ? close(true) : setOpen(true, askButton.current))}
            className={`${PILL} pointer-events-auto h-12 border border-rule bg-paper-raised text-ink shadow-float sm:h-14`}
          >
            {open ? (
              <X aria-hidden className="size-5" />
            ) : (
              <MessageSquare aria-hidden className="size-5" />
            )}
            {ta('open')}
          </button>
        )}
        <Link
          href={contactLinks.advisor()}
          className={`${PILL} pointer-events-auto hidden h-14 bg-ink text-paper shadow-float sm:flex`}
        >
          <Phone aria-hidden className="size-5" />
          {tn('advisor')}
        </Link>
      </div>

      {/* Phones: one bar with the main action and Talk to Advisor; "Ask a question" floats above it. */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-rule bg-paper-raised/95 p-2.5 backdrop-blur-md sm:hidden">
        <Link
          href="/programmes"
          data-seat-claim
          className={`${PILL} h-12 flex-1 bg-yellow text-black`}
        >
          {ts('open')}
        </Link>
        <Link
          href={contactLinks.advisor()}
          className={`${PILL} h-12 flex-1 border border-rule text-ink`}
        >
          <Phone aria-hidden className="size-[1.125rem]" />
          {tn('advisor')}
        </Link>
      </div>
    </>
  )
}
