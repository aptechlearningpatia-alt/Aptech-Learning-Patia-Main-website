'use client'

import { Bell } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'

import { type ProfileFormState, setNotificationAction } from '@/app/(frontend)/actions/profile'
import { FormAlert } from '@/components/forms/fields'
import {
  NOTIFICATION_PREFS,
  type NotificationPref,
  PROFILE_PATH,
} from '@/modules/accounts/profile-rules'

import { PANEL_CLASS, ProfilePanelHead } from './panel-head'

const idle: ProfileFormState = { status: 'idle' }

/**
 * One switch: a submit button with role="switch". While its form is saving it
 * already shows the new position (from the posted value), so it needs no
 * state of its own and stays a plain form without JavaScript. The value it
 * posts follows what it shows, so a second press while saving switches back.
 */
function PreferenceSwitch({
  checked,
  labelledBy,
  describedBy,
}: {
  checked: boolean
  labelledBy: string
  describedBy: string
}) {
  const { pending, data } = useFormStatus()
  const on = pending && data ? data.get('on') === 'true' : checked
  return (
    <>
      <input type="hidden" name="on" value={String(!on)} />
      <button
        type="submit"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        data-on={on}
        className="group flex h-11 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full"
      >
        <span
          aria-hidden
          className="flex h-8 w-[3.375rem] items-center rounded-full border-[1.5px] border-ink-soft bg-paper-sunken p-1 transition-colors duration-150 group-data-[on=true]:border-black group-data-[on=true]:bg-yellow"
        >
          <span className="size-[1.3125rem] rounded-full bg-ink-soft group-data-[on=true]:translate-x-[1.375rem] group-data-[on=true]:bg-black motion-safe:transition-transform motion-safe:duration-150" />
        </span>
      </button>
    </>
  )
}

/**
 * The email switches; each one saves as soon as it is pressed (one small form
 * per switch, so it also works without JavaScript).
 */
export function NotificationsSection({ prefs }: { prefs: Record<NotificationPref, boolean> }) {
  const t = useTranslations('profile')
  const [state, formAction] = useActionState(
    setNotificationAction,
    idle,
    `${PROFILE_PATH}#notifications`,
  )
  return (
    <section id="notifications" aria-labelledby="notifications-title" className={PANEL_CLASS}>
      <ProfilePanelHead
        icon={Bell}
        titleId="notifications-title"
        title={t('notifications.title')}
        description={t('notifications.description')}
        status={
          <p role="status" className="text-[0.8125rem] font-bold">
            {state.status === 'done' ? state.message : ''}
          </p>
        }
      />
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <ul className="flex flex-col">
        {NOTIFICATION_PREFS.map((pref) => (
          <li key={pref} className="flex items-center gap-4 border-t border-rule py-3.5">
            <span className="flex min-w-0 flex-1 flex-col gap-[0.1875rem]">
              <span id={`pref-${pref}`} className="text-[0.9375rem] font-bold">
                {t(`notifications.prefs.${pref}.title`)}
              </span>
              <span id={`pref-${pref}-desc`} className="text-sm leading-[1.45] text-ink-soft">
                {t(`notifications.prefs.${pref}.description`)}
              </span>
            </span>
            <form action={formAction} className="shrink-0">
              <input type="hidden" name="pref" value={pref} />
              <PreferenceSwitch
                checked={prefs[pref]}
                labelledBy={`pref-${pref}`}
                describedBy={`pref-${pref}-desc`}
              />
            </form>
          </li>
        ))}
      </ul>
      <p className="text-sm leading-[1.55] text-ink-soft">{t('notifications.always')}</p>
    </section>
  )
}
