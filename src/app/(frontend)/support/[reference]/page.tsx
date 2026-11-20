import config from '@payload-config'
import { MessagesSquare } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { closeRequestAction } from '@/app/(frontend)/actions/support'
import { FormNotice } from '@/components/forms/fields'
import { ReplyForm } from '@/components/forms/support-forms'
import { PANEL_CLASS, ProfilePanelHead } from '@/components/profile/panel-head'
import { StatusChip, SUPPORT_ASIDE, SUPPORT_MAIN, SUPPORT_ROW } from '@/components/support/parts'
import { SupportFrame } from '@/components/support/support-frame'
import { Button } from '@/components/ui/button'
import { createFormat } from '@/i18n/format'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { cn, initials } from '@/lib/utils'
import { requireUser } from '@/modules/accounts/current-user'
import { getRequestThread, hasBoard, listEnrolmentChoices } from '@/modules/support/queries'

type Props = PageProps<'/support/[reference]'>

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return { title: t('support'), robots: { index: false } }
}

/** A message's sender: the learner (black tile, yellow letters) or the team (yellow tile). */
function Sender({ name, team }: { name: string; team: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold max-sm:size-9',
        team ? 'bg-yellow text-black' : 'bg-black text-yellow dark:ring-1 dark:ring-rule',
      )}
    >
      {initials(name)}
    </span>
  )
}

/**
 * One help request (M33 part 2): the conversation, a reply box, the request's
 * facts and a way to close it. Only the learner who asked can open it.
 */
export default async function SupportRequestPage({ params, searchParams }: Props) {
  const { reference } = await params
  const user = await requireUser(`/support/${reference}`)
  if (!/^SR-\d{4}-\d{6}$/.test(reference)) notFound()
  const payload = await getPayload({ config })
  const thread = await getRequestThread(payload, user, reference)
  if (!thread) notFound()
  const { request, messages } = thread
  const [choices, t, locale, query] = await Promise.all([
    listEnrolmentChoices(payload, user),
    getTranslations('support'),
    getLocale(),
    searchParams,
  ])
  const format = createFormat(locale)
  const zone = user.timezone || DEFAULT_TIMEZONE
  const open = request.status !== 'closed'
  const enrolmentId =
    typeof request.enrollment === 'object' ? request.enrollment?.id : request.enrollment
  const enrolment = choices.find((c) => c.value === String(enrolmentId))
  const day = (iso: string) => format.date(todayIn(zone, new Date(iso)))
  const facts = [
    { label: t('facts.topic'), value: t(`categories.${request.category}`) },
    ...(enrolment ? [{ label: t('facts.enrolment'), value: enrolment.label }] : []),
    { label: t('facts.opened'), value: day(request.createdAt) },
    { label: t('facts.updated'), value: day(request.lastMessageAt ?? request.updatedAt) },
  ]

  return (
    <SupportFrame
      student={user.role === 'student'}
      bell={hasBoard(choices)}
      title={request.subject}
      crumbs={[{ label: t('title'), href: '/support' }, { label: request.reference ?? reference }]}
      meta={
        <p className="flex flex-wrap items-center gap-2.5 text-sm text-ink-soft">
          <StatusChip status={request.status} />
          <span>{t(`categories.${request.category}`)}</span>
        </p>
      }
    >
      {query.sent && <FormNotice message={t('sent')} />}
      <div className={SUPPORT_ROW}>
        <div className={SUPPORT_MAIN}>
          <section id="thread" aria-labelledby="thread-title" className={PANEL_CLASS}>
            <ProfilePanelHead
              icon={MessagesSquare}
              titleId="thread-title"
              title={t('threadTitle')}
              description={t('threadCount', { count: messages.length })}
            />
            <ol className="flex flex-col gap-3.5">
              {messages.map((m) => {
                const mine = (typeof m.author === 'object' ? m.author.id : m.author) === user.id
                const team = m.fromStaff ?? false
                return (
                  <li key={m.id}>
                    <article
                      className={cn(
                        'flex gap-3.5 rounded-[1.125rem] p-[1.125rem] max-sm:gap-3 max-sm:p-3.5',
                        team ? 'border border-rule bg-paper-raised' : 'bg-paper',
                      )}
                    >
                      <Sender name={m.authorName || t('teamTag')} team={team} />
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                          <strong>{mine ? t('fromYou') : m.authorName}</strong>
                          {team && (
                            <span className="rounded-full bg-yellow px-2 py-0.5 font-mono text-xs text-black">
                              {t('teamTag')}
                            </span>
                          )}
                          <time dateTime={m.createdAt} className="text-ink-soft">
                            {format.instant(new Date(m.createdAt), zone)}
                          </time>
                        </p>
                        <p className="text-[0.9375rem] leading-[1.6] break-words whitespace-pre-line">
                          {m.body}
                        </p>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ol>
          </section>
          <section id="reply" aria-labelledby="reply-title" className={PANEL_CLASS}>
            <h2 id="reply-title" className="text-[1.375rem] leading-[1.15]">
              {open ? t('replyTitle') : t('closedTitle')}
            </h2>
            {open ? (
              <>
                {request.status === 'resolved' && (
                  <p className="rounded-[1.125rem] bg-success-wash p-4 text-[0.9375rem] leading-[1.5]">
                    {t('resolvedHint')}
                  </p>
                )}
                <ReplyForm requestId={request.id} reference={request.reference!} />
              </>
            ) : (
              <div className="flex flex-col items-start gap-4">
                <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{t('closedHint')}</p>
                <Button asChild>
                  <Link href="/support/new">{t('new')}</Link>
                </Button>
              </div>
            )}
          </section>
        </div>
        <aside aria-label={t('asideLabel')} className={SUPPORT_ASIDE}>
          <section
            aria-labelledby="facts-title"
            className="flex flex-col gap-4 rounded-xl border border-rule bg-paper-raised p-6 leading-tight"
          >
            <h2 id="facts-title" className="text-[1.125rem] leading-[1.2]">
              {t('facts.title')}
            </h2>
            <dl className="flex flex-col gap-3">
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col gap-1 border-t border-rule pt-3">
                  <dt className="annot text-xs text-ink-soft">{f.label}</dt>
                  <dd className="text-[0.9375rem] font-semibold break-words">{f.value}</dd>
                </div>
              ))}
            </dl>
            {open && (
              <form
                action={closeRequestAction}
                className="flex flex-col gap-2 border-t border-rule pt-4"
              >
                <input type="hidden" name="requestId" value={request.id} />
                <input type="hidden" name="reference" value={request.reference!} />
                <p className="text-sm leading-[1.45] text-ink-soft">{t('closeHint')}</p>
                <Button type="submit" variant="outline" className="self-start">
                  {t('close')}
                </Button>
              </form>
            )}
          </section>
        </aside>
      </div>
    </SupportFrame>
  )
}
