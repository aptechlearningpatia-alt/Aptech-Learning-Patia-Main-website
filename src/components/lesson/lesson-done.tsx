'use client'

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useActionState } from 'react'

import { type LessonDoneState, setLessonDoneAction } from '@/app/(frontend)/actions/lessons'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * "Mark lesson as complete" (NX-Lesson board, D94): an ink pill that turns
 * into a green "Completed" toggle (aria-pressed). A form post, so it works
 * without JavaScript; the page re-renders with the phase's ticks and bar.
 */
export function LessonDoneButton({ lessonId, done }: { lessonId: number; done: boolean }) {
  const t = useTranslations('lesson.done')
  const [state, action, pending] = useActionState<LessonDoneState, FormData>(setLessonDoneAction, {
    error: null,
  })
  return (
    <form action={action} className="flex flex-col items-start gap-1.5">
      <input type="hidden" name="lesson" value={lessonId} />
      <input type="hidden" name="done" value={String(!done)} />
      <Button
        type="submit"
        aria-pressed={done}
        aria-busy={pending || undefined}
        className={cn(
          'h-11 px-[1.125rem] text-sm',
          done &&
            'border-success bg-success-wash text-success hover:border-success hover:bg-success-wash',
        )}
      >
        <Check aria-hidden className="size-4" strokeWidth={2.6} />
        {done ? t('completed') : t('mark')}
      </Button>
      {state.error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.error}
        </p>
      )}
    </form>
  )
}
