import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { EMAIL_NOT_VERIFIED } from '@/collections/Users'
import { userForGoogleProfile } from '@/modules/accounts/google'
import { sessionHeaders } from '@/modules/accounts/current-user'
import { registerStudent } from '@/modules/accounts/register'
import { issueSession } from '@/modules/accounts/session'
import { makeAccountToken, redeemAccountToken, TOKEN_TTL } from '@/modules/accounts/tokens'
import { composeEmail } from '@/modules/notifications/compose'

import { clearCollections } from '../helpers/test-db'

/** M8 acceptance: student accounts, email confirmation, password reset, Google linking, sessions. */
let payload: Payload
const PASSWORD = 'correct-horse-battery'
const run = Date.now()
const email = (who: string) => `${who}.${run}@accounts.test`

const register = (who: string) =>
  registerStudent(payload, {
    name: who,
    email: email(who),
    password: PASSWORD,
    ipHash: `ip-${who}`,
  })
const login = (address: string, password = PASSWORD) =>
  payload.login({ collection: 'users', data: { email: address, password } })
const authAs = (token: string) =>
  payload.auth({ headers: new Headers({ Authorization: `JWT ${token}` }) })

beforeAll(async () => {
  payload = await getPayload({ config })
})

beforeEach(async () => {
  await clearCollections(payload, ['users', 'payload-jobs', 'audit-logs'])
  // First account on a fresh install becomes the admin; create it so students stay students.
  await payload.create({
    collection: 'users',
    data: { name: 'Admin', email: email('admin'), password: PASSWORD, role: 'admin' },
    overrideAccess: true,
  })
})

describe('registration and email confirmation', () => {
  it('a new student cannot sign in until they confirm their email', async () => {
    const { user, jobIds } = await register('asha')
    expect(user.role).toBe('student')
    expect(user.emailVerifiedAt).toBeFalsy()
    expect(jobIds).toHaveLength(1)
    await expect(login(email('asha'))).rejects.toThrow(EMAIL_NOT_VERIFIED)
  })

  it('the confirmation email carries a working link; confirming allows sign-in', async () => {
    const { user } = await register('ravi')
    const message = await composeEmail(payload, 'account.verify', user.id)
    const token = message!.text.match(/verify-email\?token=([^\s)\]]+)/)![1]!
    expect(await redeemAccountToken(payload, 'verify', token)).toBe(user.id)
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    await expect(login(email('ravi'))).resolves.toMatchObject({ user: { id: user.id } })
  })

  it('rejects tampered, expired and superseded tokens', async () => {
    const { user } = await register('neha')
    const fresh = await payload.findByID({ collection: 'users', id: user.id, overrideAccess: true })
    const token = makeAccountToken('verify', user.id, fresh.verificationIssuedAt!)
    expect(await redeemAccountToken(payload, 'verify', `${token}x`)).toBeNull()
    expect(await redeemAccountToken(payload, 'reset', token)).toBeNull() // wrong purpose
    expect(
      await redeemAccountToken(payload, 'verify', token, Date.now() + TOKEN_TTL.verify + 1000),
    ).toBeNull()
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { verificationIssuedAt: new Date(Date.now() + 5000).toISOString() },
      overrideAccess: true,
    })
    expect(await redeemAccountToken(payload, 'verify', token)).toBeNull()
  })

  it('accounts created by the institute (staff, instructors) need no confirmation', async () => {
    const staff = await payload.create({
      collection: 'users',
      data: { name: 'Sam', email: email('sam'), password: PASSWORD, role: 'staff' },
      overrideAccess: true,
    })
    expect(staff.emailVerifiedAt).toBeTruthy()
    await expect(login(email('sam'))).resolves.toBeTruthy()
  })

  it('the confirmation email is skipped once the address is confirmed', async () => {
    const { user } = await register('done')
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    expect(await composeEmail(payload, 'account.verify', user.id)).toBeNull()
  })
})

describe('what students can change about themselves', () => {
  it('their profile, but not their email, role or confirmation status', async () => {
    const { user } = await register('meera')
    const updated = await payload.update({
      collection: 'users',
      id: user.id,
      data: {
        name: 'Meera I.',
        timezone: 'Asia/Dubai',
        email: 'hijack@accounts.test',
        role: 'admin',
        emailVerifiedAt: new Date().toISOString(),
        googleSub: 'stolen',
      },
      user,
      overrideAccess: false,
    })
    expect(updated.name).toBe('Meera I.')
    expect(updated.timezone).toBe('Asia/Dubai')
    const stored = await payload.findByID({
      collection: 'users',
      id: user.id,
      overrideAccess: true,
    })
    expect(stored.email).toBe(email('meera'))
    expect(stored.role).toBe('student')
    expect(stored.emailVerifiedAt).toBeFalsy()
    expect(stored.googleSub).toBeFalsy()
  })

  it('internal fields never appear in API responses', async () => {
    const { user } = await register('quiet')
    const self = await payload.findByID({
      collection: 'users',
      id: user.id,
      user,
      overrideAccess: false,
    })
    expect(self).not.toHaveProperty('verificationIssuedAt')
    expect(self).not.toHaveProperty('ipHash')
    expect(self).not.toHaveProperty('googleSub')
  })
})

describe('Google sign-in', () => {
  const profile = (who: string, overrides = {}) => ({
    sub: `g-${who}-${run}`,
    email: email(who),
    email_verified: true,
    name: who,
    ...overrides,
  })

  it('creates a confirmed student the first time, and finds the same account afterwards', async () => {
    const { user: first } = await userForGoogleProfile(payload, profile('gita'), 'ip')
    expect(first.role).toBe('student')
    expect(first.emailVerifiedAt).toBeTruthy()
    const { user: again } = await userForGoogleProfile(payload, profile('gita'), 'ip')
    expect(again.id).toBe(first.id)
  })

  it('links to an existing account with the same email (and confirms it)', async () => {
    const { user } = await register('omar')
    const { user: linked } = await userForGoogleProfile(payload, profile('omar'), 'ip')
    expect(linked.id).toBe(user.id)
    expect(linked.emailVerifiedAt).toBeTruthy()
  })

  it('a password chosen before the email was confirmed stops working once Google links it', async () => {
    // Anyone can register an address they don't own; Google proves who does.
    await register('omid')
    const { user: linked } = await userForGoogleProfile(payload, profile('omid'), 'ip')
    expect(linked.emailVerifiedAt).toBeTruthy()
    await expect(login(email('omid'))).rejects.toThrow()
  })

  it('an already-confirmed account keeps its password when Google links it', async () => {
    const { user } = await register('ines')
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    await userForGoogleProfile(payload, profile('ines'), 'ip')
    expect((await login(email('ines'))).user?.id).toBe(user.id)
  })

  it('refuses a Google account whose email Google has not verified', async () => {
    await expect(
      userForGoogleProfile(payload, profile('fake', { email_verified: false }), 'ip'),
    ).rejects.toThrow(/not verified/)
  })

  it('a Google session is a normal, revocable Payload session', async () => {
    const { user } = await userForGoogleProfile(payload, profile('sess'), 'ip')
    const { token } = await issueSession(payload, user)
    expect((await authAs(token)).user?.id).toBe(user.id)
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { sessions: [] },
      overrideAccess: true,
    })
    expect((await authAs(token)).user).toBeFalsy()
  })
})

describe('session cookie on visits from other sites', () => {
  const signedInAs = async (extra: Record<string, string>) => {
    const { user } = await userForGoogleProfile(
      payload,
      { sub: `g-visit-${run}`, email: email('visit'), email_verified: true, name: 'Visit' },
      'ip',
    )
    const { token } = await issueSession(payload, user)
    const headers = new Headers({
      Cookie: `${payload.config.cookiePrefix}-token=${token}`,
      ...extra,
    })
    return (await payload.auth({ headers: sessionHeaders(headers) })).user?.id
  }

  it('a page visit from another site (back from Google, an email link) is signed in', async () => {
    const id = await signedInAs({
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Dest': 'document',
    })
    expect(id).toBeTruthy()
  })

  it('cannot use the session from another site for anything but a page visit', async () => {
    // A script on another site fetching our pages.
    expect(
      await signedInAs({
        'Sec-Fetch-Site': 'cross-site',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
      }),
    ).toBeFalsy()
    // A form on another site posting to us.
    expect(
      await signedInAs({
        Origin: 'https://evil.example',
        'Sec-Fetch-Site': 'cross-site',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Dest': 'document',
      }),
    ).toBeFalsy()
    // Our site embedded in another site's frame.
    expect(
      await signedInAs({
        'Sec-Fetch-Site': 'cross-site',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Dest': 'iframe',
      }),
    ).toBeFalsy()
  })
})

describe('password reset', () => {
  it('changes the password and signs out every other session', async () => {
    const { user } = await register('pat')
    await payload.update({
      collection: 'users',
      id: user.id,
      data: { emailVerifiedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    const { token: oldSession } = await login(email('pat'))

    await payload.update({
      collection: 'users',
      id: user.id,
      data: { resetIssuedAt: new Date().toISOString() },
      overrideAccess: true,
    })
    const message = await composeEmail(payload, 'account.resetPassword', user.id)
    const resetToken = message!.text.match(/reset-password\?token=([^\s)\]]+)/)![1]!
    expect(await redeemAccountToken(payload, 'reset', resetToken)).toBe(user.id)

    await payload.update({
      collection: 'users',
      id: user.id,
      data: { password: 'a-brand-new-password', resetIssuedAt: null, sessions: [] },
      overrideAccess: true,
    })
    await expect(login(email('pat'))).rejects.toThrow()
    await expect(login(email('pat'), 'a-brand-new-password')).resolves.toBeTruthy()
    expect((await authAs(oldSession!)).user).toBeFalsy()
    expect(await redeemAccountToken(payload, 'reset', resetToken)).toBeNull() // used up
  })
})
