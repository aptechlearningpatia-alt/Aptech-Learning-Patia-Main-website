import type { Subject } from '@/payload-types'

/**
 * The colours a subject can wear. Each name matches a `[data-tone=…]` token set
 * in globals.css, which recolours everything inside it (stripes, week squares,
 * progress, link underlines).
 */
export const SUBJECT_TONES = ['teal', 'coral', 'indigo', 'violet', 'sky', 'saffron'] as const

export type SubjectTone = (typeof SUBJECT_TONES)[number]

/** Programme colours in the design's order (AI, Data, Full Stack, Cloud), then the two spares; fallback by position. */
export const PROGRAMME_TONES = [
  'violet',
  'teal',
  'coral',
  'sky',
  'indigo',
  'saffron',
] as const satisfies readonly SubjectTone[]

/**
 * The tone of a subject: the one staff chose, else one picked by the subject's
 * position in the ordered list, so every subject gets a steady colour without
 * setup. Undefined when the subject is unknown (the page then stays neutral).
 */
export function subjectTone(
  subject: number | Subject | null | undefined,
  subjects: Subject[],
): SubjectTone | undefined {
  if (subject == null) return undefined
  const id = typeof subject === 'object' ? subject.id : subject
  const index = subjects.findIndex((s) => s.id === id)
  const chosen = (typeof subject === 'object' ? subject.tone : subjects[index]?.tone) ?? null
  if (chosen) return chosen
  return index >= 0 ? SUBJECT_TONES[index % SUBJECT_TONES.length] : undefined
}
