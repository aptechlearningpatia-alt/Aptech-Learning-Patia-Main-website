'use server'

import config from '@payload-config'
import { logout } from '@payloadcms/next/auth'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { z } from 'zod'

import { EMAIL_NOT_VERIFIED } from '@/collections/Users'
import { clientIp, hashIp } from '@/lib/client-ip'
import { env } from '@/lib/env'
import { sendSoon } from '@/lib/jobs'
import { isValidTimeZone } from '@/lib/time'
import { homeFor, safeNext } from '@/modules/accounts/current-user'
import { signUpSchema } from '@/modules/accounts/form-schemas'
import {
  EmailTakenError,
  passwordProblem,
  registerStudent,
  resendVerification,
} from '@/modules/accounts/register'
import { setSessionCookie } from '@/modules/accounts/session'
import { issueAccountToken, redeemAccountToken, TOKEN_TTL } from '@/modules/accounts/tokens'
import { NEXT_COOKIE, NEXT_COOKIE_PATH } from '@/modules/accounts/welcome'
import { track } from '@/modules/analytics/track'
import { listProgrammes } from '@/modules/catalog/queries'
import { isRateLimited } from '@/modules/crm/rate-limit'
import { queueEmail } from '@/modules/notifications/queue'
import { withTransaction } from '@/lib/db'

export type AuthFormState =
  | { status: 'idle' }
  | {
      status: 'error'
      formError?: string
      fieldErrors: Partial<Record<string, string>>
      values: Record<string, string>
      unverifiedEmail?: string
    }
  /** Sign-up answers with the address it was sent to; the other forms with a message. */
  | { status: 'done'; message?: string; email?: string }

const payloadInstance = () => getPayload({ config })
const ipHash = async () => hashIp(clientIp(await headers()), env.PAYLOAD_SECRET)

function values(form: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  form.forEach((v, k) => {
    // Never echo passwords back to the browser.
    if (
      typeof v === 'string' &&
      !k.startsWith('$') &&
      !k.toLowerCase().includes('password') &&
      k !== 'website'
    )
      out[k] = v
  })
  return out
}

const emailField = z.email().max(254)

/** Create a student account from the sign-up form; the visitor then confirms their email (D35, D72). */
export async function registerAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const t = await getTranslations('auth')
  const v = values(form)
  // Bots fill the hidden field: same answer, nothing stored.
  if (form.get('website')) return { status: 'done', email: v.email ?? '' }

  const text = (k: string) => String(form.get(k) ?? '')
  const password = text('password')
  const parsed = signUpSchema.safeParse({
    name: text('name'),
    email: text('email'),
    phone: text('phone'),
    programme: text('programme'),
  })
  const fieldErrors: Partial<Record<string, string>> = {}
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0])
      const key = issue.message as 'required' | 'tooLong' | 'email' | 'phone' | 'choose'
      fieldErrors[field] ??=
        key === 'tooLong' ? t('errors.tooLong', { max: 120 }) : t(`errors.${key}`)
    }
  }
  const email = parsed.success ? parsed.data.email : text('email').trim().toLowerCase()
  const pw = passwordProblem(password, email)
  if (pw) fieldErrors.password ??= t(`errors.${pw}`)
  const programmeInterest = parsed.success ? parsed.data.programme : undefined
  if (
    programmeInterest !== undefined &&
    !(await listProgrammes()).some((p) => p.id === programmeInterest)
  )
    fieldErrors.programme = t('errors.choose')
  if (!parsed.success || Object.keys(fieldErrors).length)
    return { status: 'error', formError: t('errors.fixBelow'), fieldErrors, values: v }

  const payload = await payloadInstance()
  const hash = await ipHash()
  if (await isRateLimited(payload, 'users', hash))
    return { status: 'error', formError: t('errors.rateLimited'), fieldErrors: {}, values: v }

  // Where they were heading, for the confirmation page (same browser, 48 hours).
  // Set the same way whether or not the address is already registered.
  const next = safeNext(text('next'))
  const jar = await cookies()
  if (next)
    jar.set(NEXT_COOKIE, next, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: NEXT_COOKIE_PATH,
      maxAge: TOKEN_TTL.verify / 1000,
    })
  else jar.delete({ name: NEXT_COOKIE, path: NEXT_COOKIE_PATH })

  const timezone = text('timezone')
  try {
    const { jobIds } = await registerStudent(payload, {
      name: parsed.data.name,
      email,
      password,
      phone: parsed.data.phone,
      programmeInterest,
      timezone: isValidTimeZone(timezone) ? timezone : undefined,
      ipHash: hash,
    })
    sendSoon(payload, jobIds)
    after(() => track(payload, 'account_created', { path: '/register' }))
  } catch (error) {
    // Same answer whether or not the email exists, so accounts can't be discovered.
    if (!(error instanceof EmailTakenError)) {
      payload.logger.error({ err: error }, 'Registration failed')
      return { status: 'error', formError: t('errors.generic'), fieldErrors: {}, values: v }
    }
  }
  return { status: 'done', email }
}

/** Sign in with email and password. */
export async function loginAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const t = await getTranslations('auth')
  const v = values(form)
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase()
  const password = String(form.get('password') ?? '')
  if (!email || !password) {
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: {
        ...(!email && { email: t('errors.required') }),
        ...(!password && { password: t('errors.required') }),
      },
      values: v,
    }
  }

  const payload = await payloadInstance()
  let destination: string
  try {
    const result = await payload.login({ collection: 'users', data: { email, password } })
    await setSessionCookie(payload, result.token!)
    destination = safeNext(String(form.get('next') ?? ''), homeFor(result.user?.role))
  } catch (error) {
    const name = (error as Error).name
    const message = (error as Error).message
    if (message === EMAIL_NOT_VERIFIED) {
      return {
        status: 'error',
        formError: t('errors.notVerified'),
        fieldErrors: {},
        values: v,
        unverifiedEmail: email,
      }
    }
    if (name === 'LockedAuth')
      return { status: 'error', formError: t('errors.locked'), fieldErrors: {}, values: v }
    return { status: 'error', formError: t('errors.invalidLogin'), fieldErrors: {}, values: v }
  }
  redirect(destination)
}

/**
 * Send a fresh confirmation link — at most one every two minutes per account
 * (same answer whether or not the account exists, or a link was just sent).
 */
export async function resendVerificationAction(
  _prev: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const t = await getTranslations('auth')
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase()
  const payload = await payloadInstance()
  if (emailField.safeParse(email).success)
    sendSoon(payload, await resendVerification(payload, email))
  return { status: 'done', message: t('verify.resent', { email }) }
}

/** Email a password-reset link (same answer whether or not the account exists). */
export async function forgotPasswordAction(
  _prev: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const t = await getTranslations('auth')
  const v = values(form)
  const email = String(form.get('email') ?? '')
    .trim()
    .toLowerCase()
  if (!emailField.safeParse(email).success) {
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: { email: t('errors.email') },
      values: v,
    }
  }
  const payload = await payloadInstance()
  const user = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      limit: 1,
      overrideAccess: true,
    })
  ).docs[0]
  // At most one reset email every two minutes per account.
  const recent =
    user?.resetIssuedAt && Date.now() - new Date(user.resetIssuedAt).getTime() < 2 * 60_000
  if (user && !recent) {
    const jobIds = await withTransaction(payload, async (req) => {
      await issueAccountToken(req, 'reset', user.id)
      return [await queueEmail(req, 'account.resetPassword', user.id)]
    })
    sendSoon(payload, jobIds)
  }
  return { status: 'done', message: t('forgot.sent', { email }) }
}

/** Set a new password from a reset link, sign out everywhere else, then sign in here. */
export async function resetPasswordAction(
  _prev: AuthFormState,
  form: FormData,
): Promise<AuthFormState> {
  const t = await getTranslations('auth')
  const token = String(form.get('token') ?? '')
  const password = String(form.get('password') ?? '')
  const payload = await payloadInstance()
  const userId = await redeemAccountToken(payload, 'reset', token)
  if (!userId)
    return { status: 'error', formError: t('reset.invalid'), fieldErrors: {}, values: {} }

  const user = await payload.findByID({ collection: 'users', id: userId, overrideAccess: true })
  const problem = passwordProblem(password, user.email)
  if (problem)
    return {
      status: 'error',
      formError: t('errors.fixBelow'),
      fieldErrors: { password: t(`errors.${problem}`) },
      values: {},
    }

  await payload.update({
    collection: 'users',
    id: userId,
    data: {
      password,
      resetIssuedAt: null,
      sessions: [],
      // Following the link proves they own the inbox.
      emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
    },
    overrideAccess: true,
  })
  const result = await payload.login({ collection: 'users', data: { email: user.email, password } })
  await setSessionCookie(payload, result.token!)
  redirect(result.user?.role === 'student' ? '/account?reset=1' : '/admin')
}

/** Sign out: revokes this session and clears the cookie. */
export async function logoutAction(): Promise<void> {
  await logout({ config })
  redirect('/')
}
