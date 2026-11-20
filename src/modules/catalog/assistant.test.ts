import { describe, expect, it } from 'vitest'

import {
  assistantAnswer,
  type AssistantContext,
  programmeAnswer,
  type ProgrammeAssistantContext,
  understand,
} from './assistant'
import { matchFaq, matchTopic } from './assistant-topics'

const weeks = { beginner: 4, intermediate: 4, advanced: 0 }

const programme: ProgrammeAssistantContext = {
  shortName: 'AI & ML',
  phases: [
    { title: 'Python basics', project: 'Data cleaner', skills: ['Python', 'Pandas'], weeks },
    {
      title: 'Machine learning',
      project: 'Price predictor',
      skills: ['scikit-learn', 'Python'],
      weeks: { beginner: 6, intermediate: 6, advanced: 6 },
    },
  ],
  levels: ['beginner', 'intermediate', 'advanced'],
  batchTypes: ['weekday', 'weekend'],
  faqs: [{ question: 'Do I need a laptop with a GPU?', answer: 'No, a normal laptop is enough.' }],
}

const site: AssistantContext = {
  programmes: [
    {
      slug: 'ai',
      title: 'AI & Machine Learning',
      shortName: 'AI & ML',
      tagline: 'Build models.',
      projects: ['Data cleaner'],
      hasBeginner: true,
    },
  ],
  levelSpans: [{ level: 'beginner', min: 10, max: 10 }],
  batchTypes: ['weekday'],
}

describe('matchTopic', () => {
  it.each([
    ['Do you guarantee placement?', 'jobGuarantee'],
    ['what is the fee', 'fees'],
    ['How much does it cost?', 'fees'],
    ['Can I pay in EMI?', 'payment'],
    ['Are there any internships?', 'internships'],
    ['I am a fresher with no coding background', 'beginners'],
    ['which tools will I use', 'skills'],
    ['Can I study on weekends while working full-time?', 'schedule'],
    ['how do I enrol', 'enrol'],
    ['I want to talk to a human', 'advisor'],
    ['hello', 'greeting'],
    ['Will I get a mentor?', 'mentorship'],
    ['Will you help me with my resume and interviews?', 'career'],
  ])('%s → %s', (text, topic) => {
    expect(matchTopic(text)).toBe(topic)
  })

  it('returns null for text it cannot place', () => {
    expect(matchTopic('can I get a certificate')).toBeNull()
    expect(matchTopic('   ')).toBeNull()
  })
})

describe('matchFaq', () => {
  it('finds an FAQ that shares most of the question’s words', () => {
    expect(matchFaq('do I need a GPU laptop', programme.faqs)?.answer).toBe(
      'No, a normal laptop is enough.',
    )
  })
  it('ignores weak overlaps', () => {
    expect(matchFaq('what laptop', programme.faqs)).toBeNull()
  })
})

describe('understand', () => {
  it('prefers the programme’s own FAQ, then a topic, else nothing', () => {
    expect(understand('Do I need a laptop with a GPU', programme.faqs)).toEqual({
      faq: programme.faqs[0],
    })
    expect(understand('what are the fees')).toEqual({ topic: 'fees' })
    expect(understand('qwerty')).toBeNull()
  })
})

describe('programmeAnswer', () => {
  it('answers skills from the phases of the chosen level, without repeats', () => {
    expect(programmeAnswer('skills', programme, 'beginner')).toEqual({
      kind: 'skills',
      level: 'beginner',
      skills: ['Python', 'Pandas', 'scikit-learn'],
    })
  })
  it('never answers fees with an amount: it gives the shared answer', () => {
    expect(programmeAnswer('fees', programme, 'beginner')).toEqual({ kind: 'topic', topic: 'fees' })
  })
  it('hands an unknown question over to a person', () => {
    expect(programmeAnswer(null, programme, 'beginner')).toEqual({ kind: 'escalate' })
  })
})

describe('assistantAnswer', () => {
  it('answers from data where it can and shared copy otherwise', () => {
    expect(assistantAnswer('beginners', site, null)).toEqual({ kind: 'beginnersAll' })
    expect(assistantAnswer('levels', site, null).kind).toBe('duration')
    expect(assistantAnswer('career', site, null)).toEqual({ kind: 'topic', topic: 'career' })
  })
  it('falls back to the shared answer when there are no programmes', () => {
    const empty = { ...site, programmes: [], levelSpans: [] }
    expect(assistantAnswer('beginners', empty, null)).toEqual({ kind: 'topic', topic: 'beginners' })
    expect(assistantAnswer('build', empty, null)).toEqual({ kind: 'topic', topic: 'build' })
  })
})
