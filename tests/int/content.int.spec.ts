import config from '@payload-config'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { clearCollections } from '../helpers/test-db'

/** M6 acceptance: consent-gated stories, reserved page URLs, banner windows, drafts hidden. */
let payload: Payload
let body: ReturnType<typeof convertMarkdownToLexical>

const story = (overrides: Record<string, unknown> = {}) => ({
  learnerName: 'Asha Verma',
  headline: 'From accounts to SQL',
  startingPoint: 'Accounts assistant',
  story: 'It fitted around work.',
  ...overrides,
})

beforeAll(async () => {
  payload = await getPayload({ config })
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  body = convertMarkdownToLexical({ editorConfig, markdown: 'Hello **world**.' })
})

beforeEach(async () => {
  await clearCollections(payload, ['stories', 'pages', 'banners', 'articles'])
})

describe('learner stories', () => {
  it('can be saved as a draft without consent, but not published', async () => {
    await expect(
      payload.create({
        collection: 'stories',
        data: story({ _status: 'draft' }),
        draft: true,
        overrideAccess: true,
      }),
    ).resolves.toBeTruthy()
    await expect(
      payload.create({
        collection: 'stories',
        data: story({ _status: 'published' }),
        overrideAccess: true,
      }),
    ).rejects.toThrow(/consent to publish/)
  })

  it('needs a consent date as well as the consent tick', async () => {
    await expect(
      payload.create({
        collection: 'stories',
        data: story({ _status: 'published', consent: { story: true } }),
        overrideAccess: true,
      }),
    ).rejects.toThrow(/with its date/)
  })

  it('a video needs its own consent', async () => {
    await expect(
      payload.create({
        collection: 'stories',
        data: story({
          _status: 'published',
          videoUrl: 'https://video.example.com/x',
          consent: { story: true, date: new Date().toISOString() },
        }),
        overrideAccess: true,
      }),
    ).rejects.toThrow(/video/)
  })

  it('publishes with consent, stamps the date, and stays hidden from visitors while a draft', async () => {
    const published = await payload.create({
      collection: 'stories',
      data: story({
        _status: 'published',
        consent: { story: true, date: new Date().toISOString() },
      }),
      overrideAccess: true,
    })
    expect(published.publishedAt).toBeTruthy()
    await payload.create({
      collection: 'stories',
      data: story({ headline: 'Draft one', _status: 'draft' }),
      draft: true,
      overrideAccess: true,
    })
    const { docs } = await payload.find({ collection: 'stories', overrideAccess: false })
    expect(docs.map((d) => d.headline)).toEqual(['From accounts to SQL'])
  })
})

describe('pages', () => {
  it('cannot take a URL the site already uses', async () => {
    for (const slug of ['courses', 'contact', 'admin']) {
      await expect(
        payload.create({
          collection: 'pages',
          data: { title: 'X', slug, kind: 'other', body, _status: 'published' },
          overrideAccess: true,
        }),
      ).rejects.toThrow()
    }
  })

  it('drafts are hidden from visitors', async () => {
    await payload.create({
      collection: 'pages',
      data: { title: 'Live', slug: 'live', kind: 'policy', body, _status: 'published' },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'pages',
      data: { title: 'Hidden', slug: 'hidden', kind: 'policy', body, _status: 'draft' },
      draft: true,
      overrideAccess: true,
    })
    const { docs } = await payload.find({ collection: 'pages', overrideAccess: false })
    expect(docs.map((d) => d.slug)).toEqual(['live'])
  })
})

describe('banners', () => {
  it('visitors see only active banners inside their dates', async () => {
    const day = 24 * 3600_000
    const make = (message: string, extra: Record<string, unknown>) =>
      payload.create({
        collection: 'banners',
        data: { message, linkLabel: 'Go', url: '/courses', ...extra },
        overrideAccess: true,
      })
    await make('Always on', { active: true })
    await make('Switched off', { active: false })
    await make('Not started', { active: true, startsAt: new Date(Date.now() + day).toISOString() })
    await make('Expired', { active: true, endsAt: new Date(Date.now() - day).toISOString() })
    await make('In window', {
      active: true,
      startsAt: new Date(Date.now() - day).toISOString(),
      endsAt: new Date(Date.now() + day).toISOString(),
    })
    const { docs } = await payload.find({ collection: 'banners', overrideAccess: false })
    expect(docs.map((d) => d.message).sort()).toEqual(['Always on', 'In window'])
  })
})
