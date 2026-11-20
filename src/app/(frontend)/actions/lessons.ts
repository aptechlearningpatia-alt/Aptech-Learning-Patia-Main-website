'use server'

import config from '@payload-config'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { z } from 'zod'

import { getCurrentUser } from '@/modules/accounts/current-user'
import { setLessonDone } from '@/modules/learning/lessons'
import { lessonPath } from '@/modules/learning/rules'

/** The "Mark lesson as complete" form's state: an inline message when the change couldn't be saved. */
export type LessonDoneState = { error: string | null }

const doneForm = z.object({
  lesson: z.coerce.number().int().positive(),
  done: z.enum(['true', 'false']),
})

/**
 * Marks the lesson as complete, or not (D94). The service checks the learner
 * can watch it; the page then shows the new state (ticks and the phase bar).
 */
export async function setLessonDoneAction(
  _prev: LessonDoneState,
  form: FormData,
): Promise<LessonDoneState> {
  const parsed = doneForm.safeParse({ lesson: form.get('lesson'), done: form.get('done') })
  const t = await getTranslations('lesson.done')
  if (!parsed.success) return { error: t('error') }
  const { lesson, done } = parsed.data
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(lessonPath(lesson))}`)
  const result = await setLessonDone(await getPayload({ config }), user, lesson, done === 'true')
  if (!result.ok) return { error: t('error') }
  revalidatePath(lessonPath(lesson))
  return { error: null }
}
