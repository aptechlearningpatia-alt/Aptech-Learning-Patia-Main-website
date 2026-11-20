import { z } from 'zod'

import { PHONE_PATTERN } from '../crm/form-schemas'

/*
 * Validation for the enrol flow's forms (M25). Error messages are catalog keys
 * (enrol.details.errors.*), translated by the action.
 */

/** Which plan a form is for: the course from its slug and the batch by its code (never a batch id, F14). */
export const enrolTargetSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
  batch: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/i)
    .transform((code) => code.toLowerCase()),
})

/** Step 2: the learner's full name and phone, saved to their account. */
export const enrolDetailsSchema = z.object({
  name: z
    .string({ error: 'nameRequired' })
    .trim()
    .min(1, { error: 'nameRequired' })
    .max(120, { error: 'nameTooLong' }),
  phone: z
    .string({ error: 'phoneRequired' })
    .trim()
    .min(1, { error: 'phoneRequired' })
    .regex(PHONE_PATTERN, { error: 'phone' }),
})
