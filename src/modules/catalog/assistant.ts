import { matchFaq, matchTopic, type Topic, TOPICS } from './assistant-topics'
import {
  type BatchType,
  fromBasicsLevel,
  INSTALMENT_COUNT,
  type Level,
  levelRoute,
  type LevelSpan,
  levelWeeks,
} from './programmes'

export { type Topic, TOPICS } from './assistant-topics'

/**
 * The Programme Assistant (D63, D101): scripted answers, not an AI. It
 * answers from the page's programme data where it can (which programme, the
 * levels, what you learn and build, how long), from shared copy for the rest
 * (fees, mentorship, career help, enrolment, contact…), and passes anything it
 * doesn't understand to a person (WhatsApp or a call back). Pure functions;
 * the panel turns answers into text from the message catalog.
 */

/** Questions offered as suggestions on the home page and other site pages, in order. */
export const ASSISTANT_QUESTIONS = [
  'whichProgramme',
  'beginners',
  'career',
  'fees',
  'build',
  'advisor',
  'aiOrData',
  'duration',
  'mentorship',
  'internships',
] as const satisfies readonly Topic[]
/** Anything the home page's assistant can be asked: every topic. */
export type AssistantQuestion = Topic

/** Suggestions first on the career services page: career questions. */
export const CAREER_QUESTIONS = [
  'career',
  'internships',
  'jobGuarantee',
  'mentorship',
  'whichProgramme',
  'advisor',
] as const satisfies readonly Topic[]

/** What the assistant knows about one programme (plain data, no fees). */
export type AssistantProgramme = {
  slug: string
  title: string
  shortName: string
  tagline: string | null
  /** The mentor-reviewed project of each phase, in teaching order. */
  projects: string[]
  /** A course that starts from the basics is offered (the Intermediate or Advanced level). */
  hasBeginner: boolean
}

/** Everything the assistant answers from. */
export type AssistantContext = {
  programmes: AssistantProgramme[]
  levelSpans: LevelSpan[]
  /** Batch types with an open or upcoming batch. */
  batchTypes: BatchType[]
}

/** An answer from shared copy, the same on every page (links follow the page). */
type TopicAnswer = { kind: 'topic'; topic: Topic }
/** "I can't answer that": offers WhatsApp (when set up, with the question in the message) and a call back. */
type EscalateAnswer = { kind: 'escalate'; question?: string }

/** An answer as data; the panel turns it into text from the message catalog. */
export type AssistantAnswer =
  | { kind: 'greeting' }
  | { kind: 'whichProgramme'; items: { name: string; tagline: string }[] }
  | { kind: 'aiOrData' }
  | { kind: 'beginnersAll' }
  | { kind: 'beginnersSome'; names: string[] }
  | { kind: 'beginnersNone' }
  | { kind: 'build'; programme: string; projects: string[] }
  | { kind: 'duration'; spans: LevelSpan[]; batchTypes: BatchType[] }
  | { kind: 'payment' }
  | TopicAnswer
  | EscalateAnswer

/**
 * One line in the assistant's conversation. Generic: the home page and
 * programme pages ask different questions and give different answers.
 */
export type AssistantMessage<Q extends string = AssistantQuestion, A = AssistantAnswer> =
  /** `question`: which suggested question it was, so that suggestion is no longer offered. */
  | { id: number; from: 'visitor'; text: string; question: Q | null }
  | { id: number; from: 'assistant'; answer: A }

/**
 * The answer to a question on the home page or another site page.
 * `programmeSlug` picks the programme for "What will I build?" (default: the
 * first). Questions the data can't answer get the shared answer for the topic;
 * no question (nothing understood) gets the hand-over to a person.
 */
export function assistantAnswer(
  question: AssistantQuestion | null,
  context: AssistantContext,
  programmeSlug: string | null,
): AssistantAnswer {
  const { programmes } = context
  const shared: AssistantAnswer = question
    ? { kind: 'topic', topic: question }
    : { kind: 'escalate' }
  switch (question) {
    case 'whichProgramme': {
      const items = programmes.flatMap((p) =>
        p.tagline ? [{ name: p.shortName, tagline: p.tagline }] : [],
      )
      return items.length ? { kind: 'whichProgramme', items } : shared
    }
    case 'aiOrData':
      return { kind: 'aiOrData' }
    case 'beginners': {
      if (!programmes.length) return shared
      const names = programmes.filter((p) => p.hasBeginner).map((p) => p.title)
      if (!names.length) return { kind: 'beginnersNone' }
      if (names.length === programmes.length) return { kind: 'beginnersAll' }
      return { kind: 'beginnersSome', names }
    }
    case 'build': {
      const programme = programmes.find((p) => p.slug === programmeSlug) ?? programmes[0]
      if (!programme?.projects.length) return shared
      return { kind: 'build', programme: programme.title, projects: programme.projects }
    }
    case 'duration':
    case 'levels':
      return context.levelSpans.length
        ? { kind: 'duration', spans: context.levelSpans, batchTypes: context.batchTypes }
        : shared
    case 'payment':
      return { kind: 'payment' }
    default:
      return shared
  }
}

const normalise = (text: string) =>
  text.toLowerCase().replace(/\s+/g, ' ').trim().replace(/\?+$/, '').trim()

/** The question a typed text asks: an exact match of a suggested question (case, spaces and a trailing "?" ignored), else null. */
export function matchQuestion<Q extends string>(text: string, labels: Record<Q, string>): Q | null {
  const typed = normalise(text)
  if (!typed) return null
  return (
    (Object.keys(labels) as Q[]).find((question) => normalise(labels[question]) === typed) ?? null
  )
}

/** Questions offered as suggestions on a programme page, in order. */
export const PROGRAMME_QUESTIONS = [
  'beginners',
  'learn',
  'career',
  'fees',
  'build',
  'advisor',
  'levels',
  'skills',
  'duration',
  'mentorship',
] as const satisfies readonly Topic[]
/** Anything a programme page's assistant can be asked: every topic. */
export type ProgrammeQuestion = Topic

/** What the assistant knows about the programme on the page (plain data, no fees). */
export type ProgrammeAssistantContext = {
  /** Short name, used in the copy ("AI & ML"). */
  shortName: string
  phases: { title: string; project: string; skills: string[]; weeks: Record<Level, number> }[]
  /** Offered levels, in order. */
  levels: Level[]
  /** Batch types with a listed batch of this programme. */
  batchTypes: BatchType[]
  /** The programme's own FAQ list, which typed questions are matched against. */
  faqs: { question: string; answer: string }[]
}

/** A programme-page answer as data; the panel turns it into text from the message catalog. */
export type ProgrammeAnswer =
  | { kind: 'greeting'; programme: string }
  | { kind: 'beginnersYes'; phase: string }
  | { kind: 'beginnersNo'; programme: string; level: Level }
  | { kind: 'levels'; starts: { level: Level; phase: string }[] }
  | { kind: 'learn'; level: Level; phases: string[] }
  | { kind: 'skills'; level: Level; skills: string[] }
  | { kind: 'build'; level: Level; projects: string[] }
  | { kind: 'duration'; weeks: { level: Level; weeks: number }[]; batchTypes: BatchType[] }
  | { kind: 'payment'; instalments: number }
  | { kind: 'faq'; question: string; answer: string }
  | TopicAnswer
  | EscalateAnswer

/**
 * The answer to a question on a programme page, for the level the visitor
 * has chosen (the level cards, the curriculum and the plan share it).
 * Answers never carry an amount: fees appear only in "Build your plan" (D60).
 * Questions the data can't answer get the shared answer for the topic.
 */
export function programmeAnswer(
  question: ProgrammeQuestion | null,
  context: ProgrammeAssistantContext,
  level: Level,
): ProgrammeAnswer {
  const programme = context.shortName
  const shared: ProgrammeAnswer = question
    ? { kind: 'topic', topic: question }
    : { kind: 'escalate' }
  const route = (at: Level) => levelRoute(context.phases, at)
  switch (question) {
    case 'beginners': {
      const basics = fromBasicsLevel(context.levels)
      const first = basics ? route(basics)[0] : undefined
      if (first) return { kind: 'beginnersYes', phase: first.title }
      const start = context.levels[0]
      return start ? { kind: 'beginnersNo', programme, level: start } : shared
    }
    case 'levels': {
      const starts = context.levels.flatMap((at) => {
        const first = route(at)[0]
        return first ? [{ level: at, phase: first.title }] : []
      })
      return starts.length > 1 ? { kind: 'levels', starts } : shared
    }
    case 'learn': {
      const phases = route(level).map((phase) => phase.title)
      return phases.length ? { kind: 'learn', level, phases } : shared
    }
    case 'skills': {
      const skills = [...new Set(route(level).flatMap((phase) => phase.skills))]
      return skills.length ? { kind: 'skills', level, skills } : shared
    }
    case 'build': {
      const projects = route(level).map((phase) => phase.project)
      return projects.length ? { kind: 'build', level, projects } : shared
    }
    case 'duration': {
      const weeks = context.levels.flatMap((at) => {
        const total = levelWeeks(context.phases, at)
        return total > 0 ? [{ level: at, weeks: total }] : []
      })
      return weeks.length ? { kind: 'duration', weeks, batchTypes: context.batchTypes } : shared
    }
    case 'payment':
      return { kind: 'payment', instalments: INSTALMENT_COUNT }
    default:
      return shared
  }
}

/**
 * What a typed question asks, when it isn't one of the suggestions: on a
 * programme page one of its FAQs if the wording clearly matches, else the
 * topic its keywords point to, else nothing (the assistant hands over to a
 * person).
 */
export function understand(
  text: string,
  faqs: readonly { question: string; answer: string }[] = [],
): { faq: { question: string; answer: string } } | { topic: Topic } | null {
  const faq = matchFaq(text, faqs)
  if (faq) return { faq }
  const topic = matchTopic(text)
  return topic ? { topic } : null
}

/** Whether a string is a topic (e.g. a question key from a suggestion). */
export function isTopic(value: string): value is Topic {
  return (TOPICS as readonly string[]).includes(value)
}

/**
 * The site assistant's answer on any public page (D132): a suggestion's
 * answer, else what the typed text is about, else the hand-over to a person.
 * `programmeSlug` is the programme whose page is on show, if any.
 */
export function siteAnswer(
  question: AssistantQuestion | null,
  text: string,
  assistant: AssistantContext,
  programmeSlug: string | null,
): AssistantAnswer {
  if (question) return assistantAnswer(question, assistant, programmeSlug)
  const understood = understand(text)
  return understood && 'topic' in understood
    ? assistantAnswer(understood.topic, assistant, programmeSlug)
    : { kind: 'escalate', question: text }
}
