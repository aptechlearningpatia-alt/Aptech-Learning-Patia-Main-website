/**
 * Option lists for the admin panel (Payload field options). Public pages use
 * the message catalog (labels.*) instead of these labels.
 */
export const COURSE_LEVELS = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Beginner to intermediate', value: 'beginner_to_intermediate' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
] as const

export const AUDIENCES = [
  { label: 'College students', value: 'college_students' },
  { label: 'Career switchers', value: 'career_switchers' },
  { label: 'Working professionals', value: 'working_professionals' },
] as const

export type CourseLevel = (typeof COURSE_LEVELS)[number]['value']
export type Audience = (typeof AUDIENCES)[number]['value']
