import { z } from 'zod'

import { PHONE_PATTERN } from '@/modules/crm/form-schemas'

/**
 * The sign-up form (Auth board). Error messages are message-catalog keys
 * (auth.errors.*), translated by the action. The password is checked
 * separately with passwordProblem(), because one of its rules needs the email.
 * The phone takes an Indian 10-digit number or an international one with its
 * +country code (PHONE_PATTERN, shared with the other forms).
 */
export const signUpSchema = z.object({
  name: z.string().trim().min(1, { error: 'required' }).max(120, { error: 'tooLong' }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'email' }).max(254, { error: 'email' })),
  phone: z
    .string()
    .trim()
    .min(1, { error: 'required' })
    .max(32, { error: 'phone' })
    .regex(PHONE_PATTERN, { error: 'phone' }),
  /** A programme id, or '' for "Not sure yet". Whether it is a published programme is checked by the action. */
  programme: z
    .string()
    .regex(/^\d*$/, { error: 'choose' })
    .transform((v) => (v ? Number(v) : undefined)),
})

/** The sign-up form's answers once valid. */
export type SignUpInput = z.infer<typeof signUpSchema>
