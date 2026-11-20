import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'

/*
 * Student IDs (D75): "LH" + the last two digits of the sign-up year in India
 * time + "-" + a five-digit number that starts again at 00001 every year,
 * e.g. LH26-00142. The database side is student-id-service.ts.
 */

/** Every student ID matches this — and no enrolment reference (LH-2026-000123) or receipt number does. */
export const STUDENT_ID_PATTERN = /^LH\d{2}-\d{5}$/

/** The most students one sign-up year can number. */
export const MAX_STUDENT_NUMBER = 99_999

/** Sign-up years are counted in the institute's time zone. */
export const STUDENT_ID_TIMEZONE = DEFAULT_TIMEZONE

/** A sign-up year has given out every number: the account is refused, never given a wrong ID. */
export class StudentIdsExhaustedError extends Error {
  constructor(readonly year: number) {
    super(`Student IDs for ${year} have run out (${MAX_STUDENT_NUMBER} given out).`)
    this.name = 'StudentIdsExhaustedError'
  }
}

/** The sign-up year of an instant in India time: 2025-12-31T18:30:00Z is already 2026. */
export function studentIdYear(at: Date): number {
  return Number(todayIn(STUDENT_ID_TIMEZONE, at).slice(0, 4))
}

/** What every ID of `year` starts with: "LH26-" for 2026. Only 2000–2099 (the two digits would repeat). */
export function studentIdPrefix(year: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 2099)
    throw new RangeError(`No student IDs for the year ${year}`)
  return `LH${String(year % 100).padStart(2, '0')}-`
}

/** The ID of the `number`th student of `year`: formatStudentId(2026, 142) → "LH26-00142". */
export function formatStudentId(year: number, number: number): string {
  const prefix = studentIdPrefix(year)
  if (!Number.isInteger(number) || number < 1)
    throw new RangeError(`Invalid student number ${number}`)
  if (number > MAX_STUDENT_NUMBER) throw new StudentIdsExhaustedError(year)
  return `${prefix}${String(number).padStart(5, '0')}`
}

/** True for a well-formed student ID. */
export const isStudentId = (value: unknown): value is string =>
  typeof value === 'string' && STUDENT_ID_PATTERN.test(value)
