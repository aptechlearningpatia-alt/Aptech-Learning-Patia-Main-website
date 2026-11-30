'use client'

import { ArrowLeft, ArrowRight, Check, Pencil } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, type RefObject, useRef, useState } from 'react'

import { FieldError, FormAlert } from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  finderOptions,
  FINDER_PATH,
  FINDER_QUESTIONS,
  type FinderAnswers,
  type FinderCatalog,
  type FinderQuestion,
  nextStep,
  planSoFar,
} from '@/modules/catalog/finder'

import { GOAL_ICONS, OPTION_ICONS } from './finder-icons'

const TOTAL = FINDER_QUESTIONS.length

type QuizProps = {
  catalog: FinderCatalog
  answers: Partial<FinderAnswers>
  /** The question shown (0–3). */
  step: number
  /** True once the visitor has moved: new steps animate in. */
  animate: boolean
  /** The no-JS form came back with questions unanswered. */
  incomplete: boolean
  /** Gets the current question's heading (focus moves there). */
  heading: RefObject<HTMLHeadingElement | null>
  onAnswer: (question: FinderQuestion, value: string, advance: boolean) => void
  onGo: (step: number) => void
}

/**
 * The programme finder's questions (board "QUIZ"): one GET form that works
 * without JavaScript (all four questions and "See my suggestion"); with it,
 * one question at a time with the progress bar, Back, the answers so far and
 * "your plan so far" beside them. A pointer pick moves on at once; keys only
 * choose (Enter or "Next question" moves on).
 */
export function FinderQuiz({
  catalog,
  answers,
  step,
  animate,
  incomplete,
  heading,
  onAnswer,
  onGo,
}: QuizProps) {
  const t = useTranslations('finder')
  const pointer = useRef(false)
  const [pickError, setPickError] = useState<number | null>(null)
  const soFar = planSoFar(answers, catalog.programmes)
  const answered = FINDER_QUESTIONS.filter((q) => answers[q]).length
  const chips = FINDER_QUESTIONS.flatMap((q, i) => {
    const value = answers[q]
    return value && i !== step ? [{ question: q, index: i, value }] : []
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = FINDER_QUESTIONS[step]
    if (question && answers[question]) {
      setPickError(null)
      onGo(nextStep(answers, step))
    } else setPickError(step)
  }

  function choose(question: FinderQuestion, value: string, advance: boolean) {
    setPickError(null)
    onAnswer(question, value, advance)
  }

  return (
    <form
      method="get"
      action={`${FINDER_PATH}#finder`}
      noValidate
      onSubmit={submit}
      data-tone={soFar.programme?.tone}
      className="on-black finder-glow rounded-3xl border border-black p-[clamp(1.375rem,3.5vw,2.75rem)] dark:border-rule"
    >
      <input type="hidden" name="submitted" value="1" />
      <div className="finder-quiz grid gap-10">
        <div className="flex min-w-0 flex-col gap-7">
          {incomplete && <FormAlert message={t('quiz.incomplete')} />}
          <div className="finder-js flex flex-wrap items-center gap-x-[1.125rem] gap-y-3.5">
            <p className="annot text-yellow">
              {t('quiz.progress', { n: Math.min(step, TOTAL - 1) + 1, total: TOTAL })}
            </p>
            <div
              role="progressbar"
              aria-label={t('quiz.progressLabel')}
              aria-valuemin={0}
              aria-valuemax={TOTAL}
              aria-valuenow={answered}
              aria-valuetext={t('quiz.progressValue', { answered, total: TOTAL })}
              className="flex flex-[1_1_13.75rem] gap-1.5"
            >
              {FINDER_QUESTIONS.map((q, i) => (
                <span
                  key={q}
                  className={cn(
                    'h-[0.3125rem] flex-1 rounded-full transition-colors',
                    answers[q] ? 'bg-yellow' : i === step ? 'bg-ink/55' : 'bg-ink/15',
                  )}
                />
              ))}
            </div>
            {step > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => onGo(step - 1)}>
                <ArrowLeft aria-hidden />
                {t('quiz.back')}
              </Button>
            )}
          </div>

          {FINDER_QUESTIONS.map((question, index) => (
            <QuestionGroup
              key={question}
              question={question}
              index={index}
              current={index === step}
              step={step}
              catalog={catalog}
              answers={answers}
              animate={animate}
              incomplete={incomplete}
              heading={heading}
              pointer={pointer}
              pickError={pickError === index}
              onChoose={choose}
            />
          ))}

          <div className="finder-nojs">
            <Button type="submit" variant="accent" size="lg">
              {t('quiz.see')}
              <ArrowRight aria-hidden />
            </Button>
          </div>

          {chips.length > 0 && (
            <div className="finder-js flex flex-wrap items-center gap-2 border-t border-rule pt-5">
              <p className="annot mr-1 text-ink-soft">{t('quiz.soFar')}</p>
              {chips.map(({ question, index, value }) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => onGo(index)}
                  className="inline-flex min-h-[2.375rem] items-center gap-1.5 rounded-full border border-rule-strong px-3.5 text-sm text-ink transition-colors hover:border-ink"
                >
                  <span className="sr-only">{t('quiz.changeAnswer')}</span>
                  <span className="text-ink-soft">{t(`questions.${question}.short`)}:</span>
                  <span className="font-semibold">
                    {t(`questions.${question}.options.${value}.phrase` as never)}
                  </span>
                  <Pencil aria-hidden className="size-3.5 text-ink-soft" />
                </button>
              ))}
            </div>
          )}
        </div>

        <PlanAside soFar={soFar} />
      </div>
    </form>
  )
}

/** One question: heading, help, the answer cards (native radios) and, with JS, "Next question". */
function QuestionGroup({
  question,
  index,
  current,
  step,
  catalog,
  answers,
  animate,
  incomplete,
  heading,
  pointer,
  pickError,
  onChoose,
}: {
  question: FinderQuestion
  index: number
  current: boolean
  step: number
  catalog: FinderCatalog
  answers: Partial<FinderAnswers>
  animate: boolean
  incomplete: boolean
  heading: RefObject<HTMLHeadingElement | null>
  pointer: RefObject<boolean>
  pickError: boolean
  onChoose: (question: FinderQuestion, value: string, advance: boolean) => void
}) {
  const t = useTranslations('finder')
  const options = finderOptions(question, catalog.programmes)
  const goalOf = (value: string) =>
    question === 'goal' ? catalog.programmes.find((p) => p.goal === value) : undefined
  const titleId = `finder-q-${question}-title`
  const helpId = `finder-q-${question}-help`
  const errorId = `finder-q-${question}-error`
  const missing = incomplete && !answers[question]

  return (
    <div className="finder-step flex flex-col gap-7" data-current={current || undefined}>
      <div
        key={animate && current ? `step-${step}` : question}
        className={cn(
          'flex flex-col gap-2.5',
          animate && current && 'motion-safe:animate-[rise_350ms_var(--ease-out-quint)_both]',
        )}
      >
        <p className="annot text-ink-soft">
          <span className="finder-nojs">
            {t('quiz.progress', { n: index + 1, total: TOTAL })}
            {t('separator')}
          </span>
          {t(`questions.${question}.label`)}
        </p>
        <h2
          id={`finder-q-${question}`}
          ref={current ? heading : undefined}
          tabIndex={-1}
          className="text-h2"
        >
          <span className="sr-only">{t('quiz.headingPrefix', { n: index + 1, total: TOTAL })}</span>
          <span id={titleId}>{t(`questions.${question}.title`)}</span>
        </h2>
        <p id={helpId} className="text-base leading-[1.55] text-ink/80">
          {t(`questions.${question}.help`)}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-describedby={cn(helpId, (missing || pickError) && errorId) || undefined}
        aria-invalid={missing || pickError ? true : undefined}
        className={cn(
          'grid gap-3.5',
          options.length === 4 ? 'min-[701px]:grid-cols-2' : 'min-[701px]:grid-cols-3',
        )}
      >
        {options.map((value) => {
          const goal = goalOf(value)
          const Icon = goal ? GOAL_ICONS[goal.art] : OPTION_ICONS[question][value]
          const tone = goal?.tone
          const optionTitle = `finder-${question}-${value}-title`
          const optionDesc = `finder-${question}-${value}-desc`
          const schedule =
            question === 'schedule' ? catalog.schedules[value as FinderAnswers['schedule']] : null
          const description =
            question === 'schedule'
              ? schedule
                ? t('questions.schedule.description', schedule)
                : t(`questions.schedule.options.${value}.fallback` as never)
              : goal
                ? (goal.goalLine ?? '')
                : t(`questions.${question}.options.${value}.description` as never)
          return (
            <label
              key={value}
              className="group relative flex min-h-[10.5rem] cursor-pointer flex-col items-start gap-2.5 rounded-[1.125rem] border-[1.5px] border-rule-strong bg-paper-raised p-[1.375rem] text-ink transition-[translate,border-color,background-color] duration-150 hover:border-yellow has-[:checked]:border-yellow has-[:checked]:bg-yellow has-[:checked]:text-black has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-focus motion-safe:hover:-translate-y-[3px]"
            >
              <input
                type="radio"
                name={question}
                value={value}
                checked={answers[question] === value}
                aria-labelledby={optionTitle}
                aria-describedby={optionDesc}
                onChange={() => onChoose(question, value, false)}
                onPointerDown={() => {
                  pointer.current = true
                }}
                onPointerCancel={() => {
                  pointer.current = false
                }}
                onKeyDown={() => {
                  pointer.current = false
                }}
                onClick={() => {
                  if (!pointer.current) return
                  pointer.current = false
                  onChoose(question, value, true)
                }}
                className="absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none rounded-[inherit] opacity-0"
              />
              <span className="flex w-full items-start justify-between gap-2.5">
                <span
                  aria-hidden
                  className="inline-flex size-[2.875rem] items-center justify-center rounded-[0.875rem] bg-paper-sunken text-yellow group-has-[:checked]:bg-black"
                >
                  {Icon && <Icon className="size-5" />}
                </span>
                <span
                  aria-hidden
                  className="hidden size-[1.875rem] items-center justify-center rounded-full bg-black text-yellow group-has-[:checked]:inline-flex"
                >
                  <Check className="size-4" strokeWidth={3} />
                </span>
                {tone && (
                  <span
                    aria-hidden
                    data-tone={tone}
                    className="mt-1 size-3.5 rounded-full bg-tone group-has-[:checked]:hidden"
                  />
                )}
              </span>
              <span
                id={optionTitle}
                className="mt-auto font-display text-[1.5625rem] leading-[1.1] font-bold tracking-[-0.02em]"
              >
                {goal ? goal.goalTitle : t(`questions.${question}.options.${value}.title` as never)}
              </span>
              <span
                id={optionDesc}
                className="text-sm leading-[1.45] text-ink-soft group-has-[:checked]:text-black/75"
              >
                {description}
              </span>
            </label>
          )
        })}
      </div>

      {(missing || pickError) && (
        <FieldError id={errorId} message={pickError ? t('quiz.pickFirst') : t('quiz.pickOne')} />
      )}

      {current && answers[question] && (
        <div className="finder-js">
          <Button type="submit" variant="accent">
            {nextStep(answers, index) === TOTAL ? t('quiz.see') : t('quiz.next')}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}

/** "Your plan so far" beside the questions: it fills in as the answers come. */
function PlanAside({ soFar }: { soFar: ReturnType<typeof planSoFar> }) {
  const t = useTranslations('finder.soFar')
  const tl = useTranslations('labels')
  const { programme, level, type, batch } = soFar
  const rows = [
    { key: 'programme', after: 2, value: programme?.title ?? null, tone: true },
    {
      key: 'level',
      after: 3,
      value:
        programme && level
          ? t('levelValue', { level: tl(`level.${level}`), weeks: programme.weeks[level] })
          : null,
    },
    {
      key: 'batch',
      after: 4,
      value: type
        ? batch
          ? t('batchValue', { type: tl(`batchType.${type}`), days: batch.days, time: batch.time })
          : t('batchNone', { type: tl(`batchType.${type}`) })
        : null,
    },
    { key: 'next', after: 4, value: type ? (batch?.starts ?? t('nextNone')) : null },
  ] as const
  return (
    <aside
      aria-labelledby="finder-plan-title"
      className="finder-js flex flex-col gap-3.5 self-start rounded-[1.625rem] border border-rule bg-paper-raised p-6"
    >
      <h3 id="finder-plan-title" className="annot text-yellow">
        {t('title')}
      </h3>
      <p className="font-display text-2xl leading-[1.15] font-bold tracking-[-0.02em]">
        {t('lede')}
      </p>
      <dl className="flex flex-col">
        {rows.map((row) => (
          <div key={row.key} className="flex flex-col gap-1 border-t border-rule py-3.5">
            <dt className="annot text-xs text-ink-soft">{t(row.key)}</dt>
            <dd
              className={cn(
                'flex items-center gap-2.5 text-base',
                row.value ? 'font-bold text-ink' : 'text-ink-soft',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2.5 shrink-0 rounded-full',
                  !row.value ? 'bg-ink/20' : 'tone' in row ? 'bg-tone' : 'bg-yellow',
                )}
              />
              {row.value ?? t('after', { n: row.after })}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-[0.8125rem] leading-normal text-ink-soft">{t('note')}</p>
    </aside>
  )
}
