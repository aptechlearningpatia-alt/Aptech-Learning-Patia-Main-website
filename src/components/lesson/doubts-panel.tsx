'use client'

import { Check, CircleAlert, Clock3, Play } from 'lucide-react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { useActionState, useRef, useState } from 'react'

import { askDoubtAction, type DoubtFormState } from '@/app/(frontend)/actions/doubts'
import { FormAlert, FormNotice, useFocusOnError } from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { cn, initials } from '@/lib/utils'
import type { DoubtView } from '@/modules/learning/doubts'
import { videoClock } from '@/modules/learning/rules'

import { useLessonVideo } from './lesson-player'

/** A doubt as the panel shows it: the service's view plus when it was asked, already worded. */
export type DoubtItem = DoubtView & { when: string }

/** Who may do what in the panel. */
export type DoubtsMode =
  /** A learner who may ask (watch or paused access). */
  | 'ask'
  /** A learner whose recording period is over: reads, can't ask. */
  | 'closed'
  /** Staff and the programme's mentors: read, answer in the teaching area. */
  | 'preview'

/**
 * The lesson page's "Ask a doubt" tab (NX-Lesson board, D96): the learner's
 * form — with "Link to 12:48 in the video" while the page's player can seek —
 * over the doubts they may read: their own and answered ones a mentor shared
 * with the programme. A doubt linked to a moment plays the video from there.
 */
export function DoubtsPanel({
  lessonId,
  mentor,
  mode,
  viewer,
  items,
}: {
  lessonId: number
  /** The viewer's own name (their avatar's initials on their doubts). */
  viewer: string
  /** The batch mentor's first name for the board's wording; null → "your mentor". */
  mentor: string | null
  mode: DoubtsMode
  items: DoubtItem[]
}) {
  const t = useTranslations('lesson.doubts')
  const video = useLessonVideo()
  return (
    <div className="flex flex-col gap-[1.125rem]">
      {mode === 'ask' && <DoubtForm lessonId={lessonId} mentor={mentor} />}
      {mode !== 'ask' && (
        <p className="rounded-[1.125rem] bg-paper p-5 text-sm leading-[1.55] text-ink-soft">
          {t(mode)}
        </p>
      )}
      <h2 className="font-display text-[1.1875rem] font-bold">
        {t('list', { count: items.length })}
      </h2>
      {items.length === 0 ? (
        <p className="text-ink-soft">{t('empty')}</p>
      ) : (
        <ul aria-label={t('listLabel')} className="flex flex-col gap-[1.125rem]">
          {items.map((d) => (
            <li key={d.id} id={`lesson-doubt-${d.id}`}>
              <article className="flex gap-3.5 rounded-[1.25rem] border border-rule bg-paper-raised p-[1.125rem] max-sm:gap-3 max-sm:p-3.5">
                <Avatar name={d.mine ? viewer : d.askedBy} size="lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm">
                    <span className="font-bold">{d.mine ? t('you') : d.askedBy}</span>
                    <time dateTime={d.askedAt} className="text-ink-soft">
                      {d.when}
                    </time>
                    {d.atSeconds !== null &&
                      (video?.seekable ? (
                        <button
                          type="button"
                          onClick={() => video.jump(d.atSeconds!)}
                          aria-label={t('playFrom', { time: videoClock(d.atSeconds) })}
                          className="inline-flex min-h-[1.875rem] cursor-pointer items-center gap-1.5 rounded-full bg-black px-2.5 font-mono text-xs text-yellow"
                        >
                          <Play aria-hidden className="size-3 fill-current" strokeWidth={0} />
                          {videoClock(d.atSeconds)}
                        </button>
                      ) : (
                        <span className="inline-flex min-h-[1.875rem] items-center rounded-full bg-black px-2.5 font-mono text-xs text-yellow">
                          {t('at', { time: videoClock(d.atSeconds) })}
                        </span>
                      ))}
                  </p>
                  <p className="text-[0.9375rem] leading-[1.6] whitespace-pre-line">{d.question}</p>
                  {d.answer && d.mentor ? (
                    <div className="flex gap-3 rounded-2xl bg-paper p-3.5 max-sm:p-3">
                      <Avatar
                        name={d.mentor.name}
                        photo={d.mentor.photo?.url}
                        size="sm"
                        className="max-sm:hidden"
                      />
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className="text-sm">
                          <strong>{d.mentor.name}</strong>{' '}
                          <span className="ml-1 rounded-full bg-yellow px-2 py-0.5 font-mono text-xs text-black">
                            {t('mentorTag')}
                          </span>
                        </p>
                        <p className="text-[0.9375rem] leading-[1.6] whitespace-pre-line">
                          {d.answer}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="inline-flex items-center gap-2 self-start rounded-full bg-saffron-wash px-3 py-1.5 text-[0.8125rem] font-bold text-ink">
                      <Clock3 aria-hidden className="size-3.5" strokeWidth={2.5} />
                      {mode === 'preview'
                        ? t('waitingPreview')
                        : mentor
                          ? t('waiting', { mentor })
                          : t('waitingNoMentor')}
                    </p>
                  )}
                  {d.mine && d.public && (
                    <p className="annot text-xs text-ink-soft">{t('shared')}</p>
                  )}
                  {d.answerHref && (
                    <a
                      href={d.answerHref}
                      className="self-start text-sm font-bold underline underline-offset-4"
                    >
                      {d.answer ? t('edit') : t('answer')}
                    </a>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Initials (or the mentor's photo) in a circle; decorative, the name is next to it. */
function Avatar({
  name,
  photo,
  size,
  className,
}: {
  name: string
  photo?: string
  size: 'lg' | 'sm'
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-paper-sunken font-display font-bold dark:bg-rule',
        size === 'lg' ? 'size-10 text-sm max-sm:size-8 max-sm:text-xs' : 'size-8 text-xs',
        className,
      )}
    >
      {photo ? (
        <Image src={photo} alt="" fill sizes="40px" className="object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  )
}

const idle: DoubtFormState = { status: 'idle' }

/** The learner's doubt form (board: label, question, "Link to … in the video", "Post my doubt", hint). */
function DoubtForm({ lessonId, mentor }: { lessonId: number; mentor: string | null }) {
  const t = useTranslations('lesson.doubts')
  const video = useLessonVideo()
  const [state, action, pending] = useActionState(askDoubtAction, idle)
  const [attach, setAttach] = useState(true)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const fieldError = state.status === 'error' && state.field ? state.message : undefined
  const time = Math.floor(video?.time ?? 0)
  // Offered once the learner has played into the video (a link to 0:00 says nothing).
  const linkable = !!video?.seekable && time > 0
  return (
    <form
      ref={form}
      action={action}
      noValidate
      className="flex flex-col gap-2.5 rounded-[1.25rem] border border-rule bg-paper p-5 max-sm:p-4"
    >
      <input type="hidden" name="lesson" value={lessonId} />
      <input type="hidden" name="at" value={linkable && attach ? time : ''} />
      <label htmlFor="doubt-question" className="font-display text-xl leading-tight font-bold">
        {mentor ? t('label', { mentor }) : t('labelNoMentor')}
      </label>
      <textarea
        id="doubt-question"
        name="question"
        rows={3}
        placeholder={t('placeholder')}
        defaultValue={state.status === 'error' ? state.values.question : undefined}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby="doubt-question-error doubt-hint"
        className="w-full rounded-[0.875rem] border border-rule bg-paper-raised px-3.5 py-3 text-base leading-normal text-ink transition-[border-color] duration-150 placeholder:text-ink-soft hover:border-ink focus:border-ink aria-invalid:border-danger"
      />
      {/* Takes no room until there is an error (the board's empty error line). */}
      <p
        id="doubt-question-error"
        className="flex items-start gap-1.5 text-sm font-semibold text-destructive empty:hidden"
      >
        {fieldError && (
          <>
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {fieldError}
          </>
        )}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {linkable ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={attach}
            onClick={() => setAttach((on) => !on)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[0.75rem] border border-rule bg-paper-raised px-3 text-left text-sm"
          >
            <span
              aria-hidden
              className={cn(
                'inline-flex size-5 items-center justify-center rounded-md border-2 text-black',
                attach ? 'border-yellow bg-yellow' : 'border-rule-strong bg-transparent',
              )}
            >
              {attach && <Check className="size-3" strokeWidth={3.2} />}
            </span>
            <span>
              {t.rich('attach', {
                time: videoClock(time),
                clock: (chunks) => <span className="px-1 font-mono">{chunks}</span>,
              })}
            </span>
          </button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pending} className="h-12 px-[1.375rem]">
          {pending ? t('sending') : t('submit')}
        </Button>
      </div>
      <p id="doubt-hint" className="text-[0.8125rem] leading-normal text-ink-soft">
        {mentor ? t('hint', { mentor }) : t('hintNoMentor')}
      </p>
      {state.status === 'done' && <FormNotice message={state.message} />}
      {state.status === 'error' && !state.field && <FormAlert message={state.message} />}
    </form>
  )
}
