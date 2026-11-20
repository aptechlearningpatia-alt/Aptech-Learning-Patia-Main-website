'use client'

import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { type ReactNode, useActionState, useEffect, useRef, useState } from 'react'

import {
  type AuthFormState,
  forgotPasswordAction,
  loginAction,
  registerAction,
  resendVerificationAction,
  resetPasswordAction,
} from '@/app/(frontend)/actions/auth'
import {
  AUTH_BUTTON,
  AUTH_FIELDS,
  AUTH_LEDE,
  AUTH_LINK,
  AUTH_TITLE,
  AuthCard,
  GoogleLink,
  OrDivider,
} from '@/components/site/auth-parts'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import {
  FormAlert,
  FormNotice,
  Honeypot,
  PasswordField,
  SelectField,
  TextField,
  TimezoneInput,
  useFocusOnError,
} from './fields'

const idle: AuthFormState = { status: 'idle' }
const errorsOf = (s: AuthFormState) => (s.status === 'error' ? s.fieldErrors : {})
const valuesOf = (s: AuthFormState) => (s.status === 'error' ? s.values : {})

/** Moves focus to a state's title once a form is done (its card replaces the form). */
function useFocusWhenDone(state: AuthFormState) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (state.status === 'done') title.current?.focus()
  }, [state.status])
  return title
}

/** Ask for a fresh confirmation link (after an "unconfirmed" log in, and on "Check your inbox"). */
function ResendLink({ email, label }: { email: string; label?: string }) {
  const t = useTranslations('auth')
  const [state, action, pending] = useActionState(resendVerificationAction, idle)
  if (state.status === 'done') return <FormNotice message={state.message} />
  return (
    <form action={action}>
      <input type="hidden" name="email" value={email} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {label ?? t('login.resend')}
      </Button>
    </form>
  )
}

/** Email + password log in; after an "unconfirmed" error it offers a new confirmation link. */
export function LoginForm({
  next,
  defaultEmail,
  googleHref,
}: {
  /** Where to go after logging in (a safe path; '' = the role's home). */
  next: string
  /** Filled into the email field (the confirmation page). */
  defaultEmail?: string
  /** Where Google sign-in starts, or null to leave it out. */
  googleHref: string | null
}) {
  const t = useTranslations('auth')
  const [state, action, pending] = useActionState(loginAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const errors = errorsOf(state)
  const values = valuesOf(state)
  return (
    <div className="flex flex-col gap-3.5">
      <form
        ref={form}
        action={action}
        noValidate
        className={cn('flex flex-col gap-3.5', AUTH_FIELDS)}
      >
        <FormAlert message={state.status === 'error' ? state.formError : undefined} />
        <input type="hidden" name="next" value={next} />
        <TextField
          name="email"
          type="email"
          label={t('email')}
          autoComplete="email"
          required
          defaultValue={values.email ?? defaultEmail}
          error={errors.email}
        />
        <PasswordField
          name="password"
          label={t('password')}
          autoComplete="current-password"
          required
          error={errors.password}
          showLabel={t('show')}
          hideLabel={t('hide')}
        />
        <Link href="/forgot-password" className={cn('self-end', AUTH_LINK)}>
          {t('login.forgot')}
        </Link>
        <Button type="submit" size="lg" disabled={pending} className={AUTH_BUTTON}>
          {pending ? t('sending') : t('login.submit')}
        </Button>
      </form>
      {state.status === 'error' && state.unverifiedEmail && (
        <ResendLink email={state.unverifiedEmail} />
      )}
      {googleHref && (
        <>
          <OrDivider label={t('orDivider')} />
          <GoogleLink href={googleHref} label={t('google')} />
        </>
      )}
    </div>
  )
}

type SignUpProps = {
  /** Published programmes for "I'm interested in", in programme order. */
  programmes: { id: number; title: string }[]
  /** Where Google sign-in starts (keeps `next`), or null when Google isn't configured. */
  googleHref: string | null
  /** Which policy pages are published (their names are links only then). */
  policies: { terms: boolean; privacy: boolean }
  /** Safe path to come back to after the first log in ('' = none). */
  next: string
  /** Leave out the form's own heading (the sign-in dialog shows its own). */
  hideTitle?: boolean
}

/**
 * Sign up: the form, then "Check your inbox" once sent. "Use a different
 * email" starts again with an empty form (a fresh form state).
 */
export function RegisterForm(props: SignUpProps) {
  const [attempt, setAttempt] = useState(0)
  return (
    <SignUpForm
      key={attempt}
      {...props}
      restarted={attempt > 0}
      onRestart={() => setAttempt((n) => n + 1)}
    />
  )
}

function SignUpForm({
  programmes,
  googleHref,
  policies,
  next,
  hideTitle = false,
  restarted,
  onRestart,
}: SignUpProps & { restarted: boolean; onRestart: () => void }) {
  const t = useTranslations('auth')
  const [state, action, pending] = useActionState(registerAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const title = useFocusWhenDone(state)
  useEffect(() => {
    if (restarted) form.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus()
  }, [restarted])
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'

  if (state.status === 'done')
    return (
      <AuthCard titleRef={title} icon={<Mail />} title={t('register.inboxTitle')}>
        <p className={cn(AUTH_LEDE, '[overflow-wrap:anywhere]')}>
          {t.rich('register.inboxBody', {
            email: state.email ?? '',
            b: (c) => <strong className="font-semibold text-ink">{c}</strong>,
          })}
        </p>
        <p className="text-sm leading-normal text-ink-soft">
          {t.rich('register.inboxHelp', {
            login: (c) => (
              <Link href={loginHref} className="font-semibold text-ink underline">
                {c}
              </Link>
            ),
            reset: (c) => (
              <Link href="/forgot-password" className="font-semibold text-ink underline">
                {c}
              </Link>
            ),
          })}
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <ResendLink email={state.email ?? ''} label={t('register.resend')} />
          <button type="button" onClick={onRestart} className={AUTH_LINK}>
            {t('register.restart')}
          </button>
        </div>
      </AuthCard>
    )

  const errors = errorsOf(state)
  const values = valuesOf(state)
  // A policy's name is a link only while its page is published (no dead links).
  const policyLink = (href: string, published: boolean, chunks: ReactNode) =>
    published ? (
      <Link href={href} className="underline underline-offset-[0.18em]">
        {chunks}
      </Link>
    ) : (
      chunks
    )
  return (
    <div className="flex flex-col gap-[1.125rem]">
      {!hideTitle && <h1 className={AUTH_TITLE}>{t('register.title')}</h1>}
      <div className="flex flex-col gap-3.5">
        <form
          ref={form}
          action={action}
          noValidate
          className={cn('relative flex flex-col gap-3.5', AUTH_FIELDS)}
        >
          <FormAlert message={state.status === 'error' ? state.formError : undefined} />
          <Honeypot />
          <TimezoneInput />
          <input type="hidden" name="next" value={next} />
          <TextField
            name="name"
            label={t('name')}
            autoComplete="name"
            required
            maxLength={120}
            defaultValue={values.name}
            error={errors.name}
          />
          <TextField
            name="email"
            type="email"
            label={t('email')}
            autoComplete="email"
            required
            defaultValue={values.email}
            error={errors.email}
          />
          <TextField
            name="phone"
            type="tel"
            label={t('phone')}
            autoComplete="tel"
            required
            maxLength={32}
            defaultValue={values.phone}
            error={errors.phone}
          />
          <PasswordField
            name="password"
            label={t('password')}
            hint={t('passwordHint')}
            hintBesideLabel
            autoComplete="new-password"
            required
            error={errors.password}
            showLabel={t('show')}
            hideLabel={t('hide')}
          />
          <SelectField
            name="programme"
            label={t('interest')}
            options={[
              ...programmes.map((p) => ({ value: String(p.id), label: p.title })),
              { value: '', label: t('notSure') },
            ]}
            defaultValue={values.programme}
            error={errors.programme}
          />
          <Button
            type="submit"
            variant="accent"
            size="lg"
            disabled={pending}
            className={cn('mt-1.5', AUTH_BUTTON)}
          >
            {pending ? t('sending') : t('register.submit')}
          </Button>
        </form>
        {googleHref && (
          <>
            <OrDivider label={t('orDivider')} />
            <GoogleLink href={googleHref} label={t('google')} />
          </>
        )}
        <p className="text-[0.8125rem] leading-normal text-ink-soft">
          {t.rich('register.agree', {
            terms: (chunks) => policyLink('/terms', policies.terms, chunks),
            privacy: (chunks) => policyLink('/privacy', policies.privacy, chunks),
          })}
        </p>
      </div>
    </div>
  )
}

/** Ask for a password-reset link; then "Check your inbox" with focus on its title. */
export function ForgotPasswordForm() {
  const t = useTranslations('auth')
  const [state, action, pending] = useActionState(forgotPasswordAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  const title = useFocusWhenDone(state)
  if (state.status === 'done')
    return (
      <AuthCard titleRef={title} icon={<Mail />} title={t('forgot.sentTitle')}>
        <p className={cn(AUTH_LEDE, '[overflow-wrap:anywhere]')}>{state.message}</p>
      </AuthCard>
    )
  return (
    <div className="flex flex-col gap-[1.125rem]">
      <h1 className={AUTH_TITLE}>{t('forgot.title')}</h1>
      <p className={AUTH_LEDE}>{t('forgot.lede')}</p>
      <form
        ref={form}
        action={action}
        noValidate
        className={cn('flex flex-col gap-3.5', AUTH_FIELDS)}
      >
        <FormAlert message={state.status === 'error' ? state.formError : undefined} />
        <TextField
          name="email"
          type="email"
          label={t('email')}
          autoComplete="email"
          required
          defaultValue={valuesOf(state).email}
          error={errorsOf(state).email}
        />
        <Button type="submit" size="lg" disabled={pending} className={AUTH_BUTTON}>
          {pending ? t('sending') : t('forgot.submit')}
        </Button>
      </form>
    </div>
  )
}

/** Choose a new password from a reset link; saving logs the person in. */
export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations('auth')
  const [state, action, pending] = useActionState(resetPasswordAction, idle)
  const form = useRef<HTMLFormElement>(null)
  useFocusOnError(form, state)
  return (
    <form
      ref={form}
      action={action}
      noValidate
      className={cn('flex flex-col gap-3.5', AUTH_FIELDS)}
    >
      <FormAlert message={state.status === 'error' ? state.formError : undefined} />
      <input type="hidden" name="token" value={token} />
      <PasswordField
        name="password"
        label={t('newPassword')}
        hint={t('passwordHint')}
        hintBesideLabel
        autoComplete="new-password"
        required
        error={errorsOf(state).password}
        showLabel={t('show')}
        hideLabel={t('hide')}
      />
      <Button type="submit" size="lg" disabled={pending} className={AUTH_BUTTON}>
        {pending ? t('sending') : t('reset.submit')}
      </Button>
    </form>
  )
}
