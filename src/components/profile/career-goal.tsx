'use client'

import { Check, ChevronDown, Target } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FormEvent, useActionState, useEffect, useRef, useState } from 'react'

import { type ProfileFormState, saveCareerGoalAction } from '@/app/(frontend)/actions/profile'
import {
  FieldError,
  FormAlert,
  SelectField,
  TextAreaField,
  useFocusOnError,
} from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { CAREER_AIMS, type CareerAim, PROFILE_PATH } from '@/modules/accounts/profile-rules'

import { PANEL_CLASS, ProfilePanelHead } from './panel-head'

const idle: ProfileFormState = { status: 'idle' }

/** A comparable snapshot of the form's answers. */
const snapshot = (aim: string, roles: string[], programme: string, notes: string) =>
  JSON.stringify([aim, [...roles].sort(), programme, notes.trim()])

/**
 * The learner's career goal: what they are aiming for, the roles they are
 * exploring and, behind "More about your goal", the programme they're most
 * interested in and their own words. One form; Save and Undo appear once
 * something changed (always shown without JavaScript, so the form still posts).
 */
export function CareerGoalSection({
  aim,
  roles,
  options,
  programmeInterest,
  programmes,
  notes,
  hasMentor,
}: {
  aim: CareerAim | null
  roles: string[]
  /** The roles offered (the learner's programmes' career paths + what they saved). */
  options: string[]
  programmeInterest: number | null
  /** Published programmes, in programme order. */
  programmes: { id: number; title: string }[]
  notes: string
  /** A confirmed or completed enrolment: a mentor sees the goal. */
  hasMentor: boolean
}) {
  const t = useTranslations('profile')
  const [state, formAction, pending] = useActionState(
    saveCareerGoalAction,
    idle,
    `${PROFILE_PATH}#goal`,
  )
  const formRef = useRef<HTMLFormElement>(null)
  useFocusOnError(formRef, state)
  // After a save the buttons go away, so focus moves to the chosen aim (or the first one).
  useEffect(() => {
    if (state.status !== 'done') return
    const form = formRef.current
    const aim =
      form?.querySelector<HTMLInputElement>('input[name=aim]:checked') ??
      form?.querySelector<HTMLInputElement>('input[name=aim]')
    aim?.focus()
  }, [state])

  const error = state.status === 'error' ? state : null
  const initialAim = error ? error.values.aim : (aim ?? '')
  const initialRoles = error ? error.values.roles.split('\n').filter(Boolean) : roles
  const initialProgramme = error
    ? error.values.programmeInterest
    : programmeInterest
      ? String(programmeInterest)
      : ''
  const initialNotes = error ? error.values.notes : notes
  const saved = snapshot(
    aim ?? '',
    roles,
    programmeInterest ? String(programmeInterest) : '',
    notes,
  )

  const [dirty, setDirty] = useState(false)
  const [seen, setSeen] = useState(state)
  if (state !== seen) {
    setSeen(state)
    setDirty(false)
  }
  const recompute = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget)
    const now = snapshot(
      String(data.get('aim') ?? ''),
      data.getAll('roles').map(String),
      String(data.get('programmeInterest') ?? ''),
      String(data.get('notes') ?? ''),
    )
    setDirty(now !== saved)
  }

  const errors = error?.fieldErrors ?? {}
  const cardFocus =
    'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-focus'

  return (
    <section id="goal" aria-labelledby="goal-title" className={PANEL_CLASS}>
      <ProfilePanelHead
        icon={Target}
        titleId="goal-title"
        title={t('goal.title')}
        description={t('goal.description')}
        status={
          <p role="status" className="text-[0.8125rem] font-bold">
            {state.status === 'done' ? t(hasMentor ? 'goal.savedMentor' : 'goal.savedPlain') : ''}
          </p>
        }
      />
      <form
        // Remounted when the saved answers change or an error comes back, so the defaults
        // (which React restores after every action) are what was saved, or what was posted.
        key={state.status === 'error' ? JSON.stringify(state) : saved}
        ref={formRef}
        action={formAction}
        noValidate
        // Native `input` events: React's onChange skips a box ticked again after Undo (its value
        // tracker misses the form reset), which left Save hidden.
        onInput={recompute}
        onReset={() => setDirty(false)}
        className="flex flex-col gap-[1.125rem] [&_[id$=-error]:empty]:hidden"
      >
        <FormAlert message={error?.formError} />
        <fieldset
          className="min-w-0"
          aria-describedby={errors.aim ? 'profile-aim-error' : undefined}
        >
          <legend className="mb-3 text-[0.9375rem] font-bold">{t('goal.aimLegend')}</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11.25rem),1fr))] gap-2.5">
            {CAREER_AIMS.map((value) => (
              <label
                key={value}
                className={`group relative flex cursor-pointer flex-col items-start gap-1.5 rounded-[1.125rem] border-2 border-rule-strong bg-paper-raised p-4 text-ink transition-colors duration-150 hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-saffron-wash ${cardFocus}`}
              >
                <input
                  type="radio"
                  name="aim"
                  value={value}
                  defaultChecked={value === initialAim}
                  className="absolute inset-0 size-full cursor-pointer appearance-none rounded-[inherit] opacity-0"
                  aria-labelledby={`aim-${value}`}
                  aria-describedby={`aim-${value}-desc`}
                />
                <span
                  id={`aim-${value}`}
                  className="flex items-center gap-2.5 text-[0.9375rem] leading-tight font-bold"
                >
                  <span
                    aria-hidden
                    className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-ink-soft group-has-[:checked]:border-ink"
                  >
                    <span className="size-2.5 rounded-full group-has-[:checked]:bg-ink" />
                  </span>
                  {t(`goal.aims.${value}.title`)}
                </span>
                <span
                  id={`aim-${value}-desc`}
                  className="text-[0.8125rem] leading-[1.45] text-ink-soft"
                >
                  {t(`goal.aims.${value}.description`)}
                </span>
              </label>
            ))}
          </div>
          <FieldError id="profile-aim-error" message={errors.aim} />
        </fieldset>
        {options.length > 0 && (
          <fieldset
            className="min-w-0"
            aria-describedby={errors.roles ? 'profile-roles-error' : undefined}
          >
            <legend className="mb-3 text-[0.9375rem] font-bold">{t('goal.rolesLegend')}</legend>
            <div className="flex flex-wrap gap-2">
              {options.map((role) => (
                <label
                  key={role}
                  className={`group relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-rule-strong bg-paper-raised px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper-raised ${cardFocus}`}
                >
                  <input
                    type="checkbox"
                    name="roles"
                    value={role}
                    defaultChecked={initialRoles.includes(role)}
                    className="absolute inset-0 size-full cursor-pointer appearance-none rounded-[inherit] opacity-0"
                  />
                  <Check
                    aria-hidden
                    strokeWidth={3}
                    className="hidden size-3.5 group-has-[:checked]:block"
                  />
                  {role}
                </label>
              ))}
            </div>
            <FieldError id="profile-roles-error" message={errors.roles} />
          </fieldset>
        )}
        <p className="text-sm leading-[1.55] text-ink-soft">{t('goal.note')}</p>
        <details
          open={Boolean(errors.programmeInterest || errors.notes) || undefined}
          className="group/more min-w-0 border-t border-rule pt-1"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[0.9375rem] font-bold [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden
              className="size-4 transition-transform duration-150 group-open/more:rotate-180 motion-reduce:transition-none"
            />
            {t('goal.more')}
          </summary>
          <div className="flex flex-col gap-[1.125rem] pt-2.5 pb-1">
            {programmes.length > 0 && (
              <div className="max-w-[26rem] [&_label]:text-[0.9375rem] [&_label]:font-bold [&_select]:bg-paper">
                <SelectField
                  idPrefix="profile"
                  name="programmeInterest"
                  label={t('goal.programme')}
                  emptyLabel={t('goal.programmeNone')}
                  defaultValue={initialProgramme}
                  options={programmes.map((p) => ({ value: String(p.id), label: p.title }))}
                  error={errors.programmeInterest}
                />
              </div>
            )}
            <div className="[&_label]:text-[0.9375rem] [&_label]:font-bold [&_textarea]:bg-paper">
              <TextAreaField
                idPrefix="profile"
                name="notes"
                label={t('goal.notes')}
                maxLength={1000}
                defaultValue={initialNotes}
                error={errors.notes}
              />
            </div>
          </div>
        </details>
        <div className={`${dirty || error ? 'flex' : 'hidden nojs:flex'} flex-wrap gap-2.5`}>
          <Button
            type="submit"
            disabled={pending}
            className="h-[2.875rem] px-5 text-[0.9375rem] font-bold"
          >
            {pending ? t('saving') : t('goal.save')}
          </Button>
          {dirty && (
            <Button type="reset" variant="outline" className="h-11 px-4 text-sm">
              {t('goal.undo')}
            </Button>
          )}
        </div>
      </form>
    </section>
  )
}
