'use client'

import { useLocale, useTranslations } from 'next-intl'

import {
  type AssistantPlace,
  EscalateAnswer,
  TopicAnswer,
} from '@/components/site/assistant-shared'
import { intlLocales } from '@/i18n/config'
import type { AssistantAnswer } from '@/modules/catalog/assistant'
import type { LevelSpan } from '@/modules/catalog/programmes'

const list = 'mt-1 list-disc space-y-0.5 pl-5'

/**
 * A scripted answer on the home page or another site page, as text from the
 * message catalog. `place` decides where shared answers link to.
 */
export function HomeAnswerText({
  answer,
  place = 'home',
}: {
  answer: AssistantAnswer
  place?: AssistantPlace
}) {
  const t = useTranslations('home.assistant.answers')
  const tl = useTranslations('labels')
  const tf = useTranslations('home.faq')
  const locale = useLocale()
  const join = (items: string[]) =>
    new Intl.ListFormat(intlLocales[locale], { style: 'long', type: 'conjunction' }).format(items)
  const weeks = (span: LevelSpan) =>
    span.min === span.max
      ? tf('weeks', { weeks: span.min })
      : tf('weeksRange', { min: span.min, max: span.max })

  switch (answer.kind) {
    case 'greeting':
      return (
        <>
          <p>{t('greeting')}</p>
          <p className="mt-2 text-ink-soft">{t('greetingDemo')}</p>
        </>
      )
    case 'whichProgramme':
      return (
        <>
          <p>{t('whichProgramme')}</p>
          <ul className={list}>
            {answer.items.map((item, i) => (
              <li key={`${i}-${item.name}`}>{t('whichProgrammeItem', item)}</li>
            ))}
          </ul>
        </>
      )
    case 'topic':
      return <TopicAnswer topic={answer.topic} place={place} />
    case 'escalate':
      return <EscalateAnswer question={answer.question} />
    case 'aiOrData':
    case 'payment':
    case 'beginnersAll':
    case 'beginnersNone':
      return <p>{t(answer.kind)}</p>
    case 'beginnersSome':
      return <p>{t('beginnersSome', { names: join(answer.names), count: answer.names.length })}</p>
    case 'build':
      return (
        <>
          <p>{t('build', { programme: answer.programme })}</p>
          <ul className={list}>
            {answer.projects.map((project, i) => (
              <li key={`${i}-${project}`}>{project}</li>
            ))}
          </ul>
        </>
      )
    case 'duration':
      return (
        <>
          <p>{t('duration')}</p>
          <ul className={list}>
            {answer.spans.map((span) => (
              <li key={span.level}>
                {t('durationItem', { level: tl(`level.${span.level}`), weeks: weeks(span) })}
              </li>
            ))}
          </ul>
          {answer.batchTypes.length > 0 && (
            <p className="mt-1">
              {t('batchTypes', {
                types: join(answer.batchTypes.map((type) => tl(`batchType.${type}`))),
              })}
            </p>
          )}
        </>
      )
  }
}
