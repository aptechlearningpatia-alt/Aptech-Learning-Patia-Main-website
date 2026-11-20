'use client'

import { ArrowRight, MessageCircle, Phone } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { cn } from '@/lib/utils'
import type { Topic } from '@/modules/catalog/assistant'
import { INSTALMENT_COUNT } from '@/modules/catalog/programmes'

import { useSiteContact } from './site-contact'

/**
 * Where an answer is shown: a programme page links to its own sections
 * (#plan, #modules…); the home page and other pages link to site pages.
 */
export type AssistantPlace = 'programme' | 'home' | 'site'

type Action =
  | { kind: 'link'; href: string; label: string; external?: boolean }
  | { kind: 'advisor'; label: string }
  | { kind: 'whatsapp'; href: string; label: string }

const actionClass =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.8125rem] font-semibold transition-colors duration-150'

/** Links and buttons under an answer: where to read more, or how to reach a person. */
function Actions({ actions }: { actions: Action[] }) {
  const { openAdvisor } = useSiteContact()
  if (!actions.length) return null
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5">
      {actions.map((action) => (
        <li key={`${action.kind}-${action.label}`}>
          {action.kind === 'advisor' ? (
            <button
              type="button"
              onClick={(event) => openAdvisor(event.currentTarget)}
              className={cn(actionClass, 'bg-yellow text-black hover:bg-yellow-pale')}
            >
              <Phone aria-hidden className="size-3.5" />
              {action.label}
            </button>
          ) : action.kind === 'whatsapp' ? (
            <a
              href={action.href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(actionClass, 'bg-whatsapp text-whatsapp-ink hover:opacity-90')}
            >
              <MessageCircle aria-hidden className="size-3.5" />
              {action.label}
            </a>
          ) : (
            <a
              href={action.href}
              {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className={cn(
                actionClass,
                'border border-rule bg-paper-raised text-ink hover:border-ink',
              )}
            >
              {action.label}
              <ArrowRight aria-hidden className="size-3.5" />
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * The hand-over when the assistant can't answer (D101): it says so plainly
 * and offers WhatsApp (only with a number in Site settings, with a message
 * that says which page and question it was) and a free call back, which opens
 * on this page. It never pretends a person is in the chat.
 */
export function EscalateAnswer({ question }: { question?: string }) {
  const t = useTranslations('assistant')
  const { whatsappLink } = useSiteContact()
  const whatsapp = whatsappLink(question)
  return (
    <>
      <p>{t('escalate')}</p>
      <p className="mt-1.5">{whatsapp ? t('escalateWhatsapp') : t('escalateCall')}</p>
      <Actions
        actions={[
          ...(whatsapp
            ? [{ kind: 'whatsapp' as const, href: whatsapp, label: t('actions.whatsapp') }]
            : []),
          { kind: 'advisor', label: t('actions.callBack') },
        ]}
      />
    </>
  )
}

/**
 * An answer from shared copy (assistant.topics), with links that suit the
 * page: on a programme page to its own sections, elsewhere to the site's
 * pages. Used for every topic the page's data doesn't answer.
 */
export function TopicAnswer({ topic, place }: { topic: Topic; place: AssistantPlace }) {
  const t = useTranslations('assistant')
  const { communityUrl, whatsappLink } = useSiteContact()
  const onProgramme = place === 'programme'
  const programmes: Action = { kind: 'link', href: '/programmes', label: t('actions.programmes') }
  const plan: Action = onProgramme
    ? { kind: 'link', href: '#plan', label: t('actions.plan') }
    : programmes
  const community: Action[] = communityUrl
    ? [{ kind: 'link', href: communityUrl, label: t('actions.community'), external: true }]
    : []
  const advisor: Action = { kind: 'advisor', label: t('actions.callBack') }
  const whatsapp = whatsappLink()

  const actions: Record<Topic, Action[]> = {
    greeting: [],
    whichProgramme: [
      { kind: 'link', href: '/programme-finder', label: t('actions.finder') },
      programmes,
    ],
    aiOrData: [{ kind: 'link', href: '/programme-finder', label: t('actions.finder') }],
    beginners: [programmes],
    levels: onProgramme
      ? [{ kind: 'link', href: '#levels', label: t('actions.levels') }]
      : [programmes],
    learn: onProgramme
      ? [{ kind: 'link', href: '#modules', label: t('actions.curriculum') }]
      : [programmes],
    skills: onProgramme
      ? [{ kind: 'link', href: '#modules', label: t('actions.curriculum') }]
      : [programmes],
    build: onProgramme
      ? [{ kind: 'link', href: '#builds', label: t('actions.projects') }]
      : [programmes],
    duration: [plan],
    schedule: [plan],
    fees: [plan, advisor],
    payment: [plan],
    mentorship: onProgramme
      ? [{ kind: 'link', href: '#mentors', label: t('actions.mentors') }]
      : [programmes],
    career: [{ kind: 'link', href: '/career-services', label: t('actions.careerServices') }],
    jobGuarantee: [{ kind: 'link', href: '/career-services', label: t('actions.careerServices') }],
    internships: [
      ...community,
      { kind: 'link', href: '/career-services', label: t('actions.careerServices') },
    ],
    enrol: [plan],
    demo: [{ kind: 'link', href: '/book-a-demo', label: t('actions.demo') }],
    community: community.length ? community : [advisor],
    contact: [
      advisor,
      ...(whatsapp
        ? [{ kind: 'whatsapp' as const, href: whatsapp, label: t('actions.whatsapp') }]
        : []),
      { kind: 'link', href: '/contact', label: t('actions.message') },
    ],
    advisor: [advisor],
  }

  const text =
    topic === 'community' && !communityUrl
      ? t('topics.communityNone')
      : onProgramme && (topic === 'fees' || topic === 'enrol' || topic === 'schedule')
        ? t(`topics.${topic}Here`, { count: INSTALMENT_COUNT })
        : t(`topics.${topic}`, { count: INSTALMENT_COUNT })
  return (
    <>
      <p>{text}</p>
      <Actions actions={actions[topic]} />
    </>
  )
}
