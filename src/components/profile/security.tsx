'use client'

import { MonitorSmartphone, Shield } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useActionState, useEffect, useRef, useState } from 'react'

import { logoutAction } from '@/app/(frontend)/actions/auth'
import {
  changePasswordAction,
  type ProfileFormState,
  securityAction,
} from '@/app/(frontend)/actions/profile'
import { Chip } from '@/components/blueprint/chip'
import { FormAlert, PasswordField, useFocusOnError } from '@/components/forms/fields'
import { Button } from '@/components/ui/button'
import { PROFILE_PATH } from '@/modules/accounts/profile-rules'

import { PANEL_CLASS, ProfilePanelHead } from './panel-head'

const idle: ProfileFormState = { status: 'idle' }
const ROW_BUTTON = 'h-11 bg-paper-raised px-4 text-sm'
/** This device and the newest others; "Sign out of all other devices" ends the rest too. */
const DEVICES_SHOWN = 6
const FALLBACK_LINK =
  'hidden h-11 items-center rounded-full border-[1.5px] border-rule-strong px-4 text-sm font-semibold nojs:inline-flex'

/** The change-password form, opened in place under the Password row. */
function ChangePasswordForm({
  state,
  action,
  pending,
  onCancel,
}: {
  state: ProfileFormState
  action: (form: FormData) => void
  pending: boolean
  onCancel: () => void
}) {
  const t = useTranslations('profile')
  const formRef = useRef<HTMLFormElement>(null)
  useFocusOnError(formRef, state)
  useEffect(() => {
    // Opening the form puts the caret in "Current password".
    formRef.current?.querySelector<HTMLInputElement>('#field-currentPassword')?.focus()
  }, [])
  const errors = state.status === 'error' ? state.fieldErrors : {}
  return (
    <form
      ref={formRef}
      action={action}
      noValidate
      className="flex basis-full flex-col gap-4 pt-2 [&_[id$=-error]:empty]:hidden [&_input]:bg-paper [&_label]:text-[0.8125rem] [&_label]:font-semibold"
    >
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.75rem),1fr))] gap-x-5 gap-y-4">
        <PasswordField
          name="currentPassword"
          label={t('security.current')}
          autoComplete="current-password"
          showLabel={t('security.show')}
          hideLabel={t('security.hide')}
          error={errors.currentPassword}
        />
        <PasswordField
          name="newPassword"
          label={t('security.new')}
          hint={t('security.newHint')}
          hintBesideLabel
          autoComplete="new-password"
          showLabel={t('security.show')}
          hideLabel={t('security.hide')}
          error={errors.newPassword}
        />
      </div>
      <p className="text-sm text-ink-soft">{t('security.changeNote')}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button
          type="submit"
          disabled={pending}
          className="h-[2.875rem] px-5 text-[0.9375rem] font-bold"
        >
          {pending ? t('saving') : t('security.saveNew')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className={`${ROW_BUTTON} nojs:hidden`}
        >
          {t('cancel')}
        </Button>
        <a href={`${PROFILE_PATH}#security`} className={FALLBACK_LINK}>
          {t('cancel')}
        </a>
      </div>
    </form>
  )
}

/**
 * Security: the password (change it with the current one, or get a link to set
 * one when the account was made with Google), the Google sign-in status and
 * the devices signed in, each of which can be signed out.
 */
export function SecuritySection({
  password,
  google,
  sessions,
  startChanging,
  passwordChanged,
}: {
  /** `line` is server-formatted ("Last changed on Sat 7 Nov 2026"). */
  password: { mode: 'change' | 'set'; line: string }
  google: { available: boolean; linked: boolean }
  sessions: { id: string; title: string; until: string; current: boolean; signOutLabel: string }[]
  /** `?edit=password`. */
  startChanging: boolean
  /** `?password=changed`. */
  passwordChanged: boolean
}) {
  const t = useTranslations('profile')
  const [securityState, securityFormAction] = useActionState(
    securityAction,
    idle,
    `${PROFILE_PATH}#security`,
  )
  const [changeState, changeAction, changePending] = useActionState(
    changePasswordAction,
    idle,
    `${PROFILE_PATH}#security`,
  )
  const [changing, setChanging] = useState(startChanging)
  const [seen, setSeen] = useState(changeState)
  if (changeState !== seen) {
    setSeen(changeState)
    if (changeState.status === 'error') setChanging(true)
  }
  const changeRef = useRef<HTMLButtonElement>(null)
  /** Cancel puts focus back on "Change password" once the form has closed. */
  const returnFocus = useRef(false)
  useEffect(() => {
    if (changing || !returnFocus.current) return
    returnFocus.current = false
    changeRef.current?.focus()
  }, [changing])

  const statusMessage =
    securityState.status === 'done'
      ? securityState.message
      : passwordChanged
        ? t('security.changed')
        : ''

  return (
    <section id="security" aria-labelledby="security-title" className={PANEL_CLASS}>
      <ProfilePanelHead
        icon={Shield}
        titleId="security-title"
        title={t('security.title')}
        description={t('security.description')}
        status={
          <p role="status" className="text-[0.8125rem] font-bold">
            {statusMessage}
          </p>
        }
      />
      <FormAlert message={securityState.status === 'error' ? securityState.formError : undefined} />
      <ul className="flex flex-col">
        <li className="flex flex-wrap items-center justify-between gap-3 border-t border-rule py-4">
          <span className="flex min-w-0 flex-[1_1_16.25rem] flex-col gap-[0.1875rem]">
            <span className="text-[0.9375rem] font-bold">{t('security.password')}</span>
            <span className="text-sm text-ink-soft">{password.line}</span>
          </span>
          {password.mode === 'set' ? (
            <form action={securityFormAction}>
              <input type="hidden" name="intent" value="send_password_link" />
              <Button type="submit" variant="outline" className={ROW_BUTTON}>
                {t('security.setLink')}
              </Button>
            </form>
          ) : (
            !changing && (
              <>
                <Button
                  ref={changeRef}
                  type="button"
                  variant="outline"
                  onClick={() => setChanging(true)}
                  className={`${ROW_BUTTON} nojs:hidden`}
                >
                  {t('security.change')}
                </Button>
                <a href={`${PROFILE_PATH}?edit=password#security`} className={FALLBACK_LINK}>
                  {t('security.change')}
                </a>
              </>
            )
          )}
          {password.mode === 'change' && changing && (
            <ChangePasswordForm
              state={changeState}
              action={changeAction}
              pending={changePending}
              onCancel={() => {
                returnFocus.current = true
                setChanging(false)
              }}
            />
          )}
        </li>
        {google.available && (
          <li className="flex flex-col gap-[0.1875rem] border-t border-rule py-4">
            <span className="text-[0.9375rem] font-bold">{t('security.google')}</span>
            <span className="text-sm text-ink-soft">
              {google.linked ? t('security.googleLinked') : t('security.googleNotLinked')}
            </span>
          </li>
        )}
        <li className="flex flex-col gap-2.5 border-t border-rule pt-4 pb-1">
          <h3 className="font-sans text-[0.9375rem] leading-normal font-bold tracking-normal">
            {t('security.devices')}
          </h3>
          <ul className="flex flex-col gap-2.5">
            {sessions.slice(0, DEVICES_SHOWN).map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center gap-3 rounded-[1rem] bg-paper px-3.5 py-3 dark:bg-paper-sunken"
              >
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-[0.75rem] bg-paper-raised"
                >
                  <MonitorSmartphone className="size-5" />
                </span>
                <span className="flex min-w-0 flex-[1_1_12.5rem] flex-col gap-0.5">
                  <span className="text-[0.9375rem] font-semibold">{s.title}</span>
                  <span className="text-[0.8125rem] text-ink-soft">{s.until}</span>
                </span>
                {s.current ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <Chip tone="solid" className="px-2.5 py-1 text-xs font-bold">
                      {t('security.thisDevice')}
                    </Chip>
                    <form action={logoutAction}>
                      <Button
                        type="submit"
                        variant="outline"
                        aria-label={t('security.signOutThis')}
                        className={ROW_BUTTON}
                      >
                        {t('security.signOut')}
                      </Button>
                    </form>
                  </span>
                ) : (
                  <form action={securityFormAction}>
                    <input type="hidden" name="intent" value="sign_out_session" />
                    <input type="hidden" name="sid" value={s.id} />
                    <Button
                      type="submit"
                      variant="outline"
                      aria-label={s.signOutLabel}
                      className={ROW_BUTTON}
                    >
                      {t('security.signOut')}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {sessions.length > DEVICES_SHOWN && (
            <p className="text-sm text-ink-soft">
              {t('security.more', { count: sessions.length - DEVICES_SHOWN })}
            </p>
          )}
        </li>
      </ul>
      {sessions.some((s) => !s.current) && (
        <form action={securityFormAction} className="self-start">
          <input type="hidden" name="intent" value="sign_out_others" />
          <button
            type="submit"
            className="cursor-pointer py-2.5 text-sm font-bold underline decoration-1 underline-offset-[5px] hover:decoration-2"
          >
            {t('security.signOutOthers')}
          </button>
        </form>
      )}
    </section>
  )
}
