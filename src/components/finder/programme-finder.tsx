'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { reportEvent } from '@/components/site/track-view'
import {
  FINDER_PATH,
  FINDER_QUESTIONS,
  type FinderAnswers,
  type FinderCatalog,
  type FinderQuestion,
  finderHref,
  firstOpen,
  isComplete,
  nextStep,
  recommend,
} from '@/modules/catalog/finder'

import { FinderQuiz } from './finder-quiz'
import { FinderResult } from './finder-result'

const RESULT = FINDER_QUESTIONS.length

/**
 * The programme finder's stage (M23): the quiz, then the suggestion. Answers
 * live in state (and, once finished, in the address, so a result can be
 * reloaded or shared); focus moves to each new question's heading and to the
 * result heading. Reports finder_started on the first answer and
 * finder_completed when the quiz reaches a result, once per page load.
 */
export function ProgrammeFinder({
  catalog,
  initialAnswers,
  startAt,
  incomplete,
}: {
  catalog: FinderCatalog
  initialAnswers: Partial<FinderAnswers>
  startAt: 'quiz' | 'result'
  /** The no-JS form came back with questions unanswered. */
  incomplete: boolean
}) {
  const [answers, setAnswers] = useState(initialAnswers)
  const [step, setStep] = useState(startAt === 'result' ? RESULT : (firstOpen(initialAnswers) ?? 0))
  // Set by the visitor's first move: from then on each new step animates in and takes focus.
  const [moved, setMoved] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const started = useRef(false)

  useEffect(() => {
    if (moved) heading.current?.focus()
  }, [step, moved])

  const plan = useMemo(
    () => (step === RESULT && isComplete(answers) ? recommend(answers, catalog.programmes) : null),
    [step, answers, catalog.programmes],
  )

  function go(to: number, next: Partial<FinderAnswers> = answers) {
    setMoved(true)
    setStep(to)
    if (to === RESULT && isComplete(next)) {
      window.history.replaceState(null, '', finderHref(next))
      const suggestion = recommend(next, catalog.programmes)
      if (suggestion) reportEvent('finder_completed', suggestion.programme.id)
    }
  }

  function answer(question: FinderQuestion, value: string, advance: boolean) {
    const next = { ...answers, [question]: value } as Partial<FinderAnswers>
    setAnswers(next)
    if (!started.current) {
      started.current = true
      reportEvent('finder_started')
    }
    if (advance) go(nextStep(next, FINDER_QUESTIONS.indexOf(question)), next)
  }

  function restart() {
    setAnswers({})
    window.history.replaceState(null, '', FINDER_PATH)
    go(0, {})
  }

  if (plan && isComplete(answers)) {
    return (
      <FinderResult
        plan={plan}
        answers={answers}
        heading={heading}
        animate={moved}
        onChange={() => go(0)}
        onRestart={restart}
      />
    )
  }
  return (
    <FinderQuiz
      catalog={catalog}
      answers={answers}
      step={Math.min(step, RESULT - 1)}
      animate={moved}
      incomplete={incomplete && !moved}
      heading={heading}
      onAnswer={answer}
      onGo={go}
    />
  )
}
