import config from '@payload-config'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { getPayload, type Payload } from 'payload'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { redirectFor } from '@/modules/content/page-content'
import { listArticleTopics, listBlogArticles } from '@/modules/content/queries'
import type { User } from '@/payload-types'
import { seedPageContent } from '@/seed/page-content'

import { makeUser, resetWorld } from '../helpers/fixtures'
import { clearCollections } from '../helpers/test-db'

/** M42 (D141–D145): what staff change in the admin, and who may change it. */
let payload: Payload
let student: User
let instructor: User
let staff: User
let admin: User

const as = (user: User) => ({ overrideAccess: false, user }) as const

beforeAll(async () => {
  payload = await getPayload({ config })
  await resetWorld(payload)
  student = await makeUser(payload, 'student', 'student')
  instructor = await makeUser(payload, 'instructor', 'teacher')
  staff = await makeUser(payload, 'staff', 'staff')
  admin = await makeUser(payload, 'admin', 'boss')
})

describe('Page content (home and About words)', () => {
  it('anyone can read it; staff and admins can change it', async () => {
    await payload.updateGlobal({
      slug: 'page-content',
      data: { home: { hero: { title: 'Grow with *us*' } } },
      ...as(staff),
    })
    const read = await payload.findGlobal({ slug: 'page-content', overrideAccess: false })
    expect(read.home?.hero?.title).toBe('Grow with *us*')
    await expect(
      payload.updateGlobal({
        slug: 'page-content',
        data: { home: { hero: { title: 'Admin title' } } },
        ...as(admin),
      }),
    ).resolves.toBeTruthy()
  })

  it('cannot be changed by students, instructors or visitors', async () => {
    for (const user of [student, instructor]) {
      await expect(
        payload.updateGlobal({
          slug: 'page-content',
          data: { home: { hero: { title: 'Hacked' } } },
          ...as(user),
        }),
      ).rejects.toThrow()
    }
    await expect(
      payload.updateGlobal({
        slug: 'page-content',
        data: { home: { hero: { title: 'Hacked' } } },
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('the seed fills empty sections with the current wording and never overwrites staff changes', async () => {
    await payload.updateGlobal({
      slug: 'page-content',
      data: { home: { hero: { title: null }, faq: { items: [] } } },
      overrideAccess: true,
    })
    await seedPageContent(payload)
    const filled = await payload.findGlobal({ slug: 'page-content', overrideAccess: true })
    expect(filled.home?.hero?.title).toBe('Get *job-ready* in')
    expect(filled.home?.faq?.items?.length).toBe(6)
    expect(filled.home?.services?.cards?.map((c) => c.action)).toEqual([
      'book_resume',
      'book_mock',
      'advisor',
    ])

    await payload.updateGlobal({
      slug: 'page-content',
      data: { home: { faq: { items: [{ question: 'Own question?', answer: 'Own answer.' }] } } },
      overrideAccess: true,
    })
    await seedPageContent(payload)
    const kept = await payload.findGlobal({ slug: 'page-content', overrideAccess: true })
    expect(kept.home?.faq?.items?.map((i) => i.question)).toEqual(['Own question?'])
  })
})

describe('Site settings: menus, footer and old addresses', () => {
  it('staff cannot change Site settings; admins can', async () => {
    await expect(
      payload.updateGlobal({
        slug: 'site-settings',
        data: { headerLinks: [{ label: 'Courses', url: '/programmes' }] },
        ...as(staff),
      }),
    ).rejects.toThrow()
    await expect(
      payload.updateGlobal({
        slug: 'site-settings',
        data: { headerLinks: [{ label: 'Courses', url: '/programmes' }] },
        ...as(admin),
      }),
    ).resolves.toBeTruthy()
  })

  it('refuses links that are neither a page of the site nor https', async () => {
    for (const url of ['javascript:alert(1)', '//evil.example', 'http://plain.example']) {
      await expect(
        payload.updateGlobal({
          slug: 'site-settings',
          data: { footerLinks: [{ label: 'Bad', url }] },
          ...as(admin),
        }),
      ).rejects.toThrow()
    }
    await expect(
      payload.updateGlobal({
        slug: 'site-settings',
        data: { redirects: [{ from: 'about-us.php', to: '/about' }] },
        ...as(admin),
      }),
    ).rejects.toThrow()
  })

  it('an old address leads to its course while it is a published programme, else to /programmes', async () => {
    const redirects = [
      { from: '/AI-Course.php/', course: 7 },
      { from: '/about-us.php', to: '/about' },
      { from: '/loop.php', to: '/loop.php' },
    ]
    const published = (id: number) => (id === 7 ? '/programmes/ai' : null)
    expect(redirectFor('/ai-course.php', redirects, published)).toBe('/programmes/ai')
    expect(redirectFor('/ai-course.php', redirects, () => null)).toBe('/programmes')
    expect(redirectFor('/about-us.php?x=1', redirects, published)).toBe('/about')
    expect(redirectFor('/loop.php', redirects, published)).toBeNull()
    expect(redirectFor('/unknown.php', redirects, published)).toBeNull()
  })
})

describe('Blog topics', () => {
  beforeEach(async () => {
    await clearCollections(payload, ['articles', 'article-topics'])
  })

  it('anyone can read them; only staff and admins can add, change or remove them', async () => {
    for (const user of [student, instructor]) {
      await expect(
        payload.create({
          collection: 'article-topics',
          data: { name: 'Nope' },
          ...as(user),
        }),
      ).rejects.toThrow()
    }
    const topic = await payload.create({
      collection: 'article-topics',
      data: { name: 'Cyber security', art: 'network' },
      ...as(staff),
    })
    expect(topic.slug).toBe('cyber-security')
    await expect(
      payload.delete({ collection: 'article-topics', id: topic.id, ...as(student) }),
    ).rejects.toThrow()
    const listed = await payload.find({ collection: 'article-topics', overrideAccess: false })
    expect(listed.docs.map((d) => d.name)).toEqual(['Cyber security'])
  })

  it('a new topic shows on the blog with its articles, in the staff order', async () => {
    const later = await payload.create({
      collection: 'article-topics',
      data: { name: 'Careers', order: 2 },
      overrideAccess: true,
    })
    const first = await payload.create({
      collection: 'article-topics',
      data: { name: 'Cyber security', art: 'network', order: 1 },
      overrideAccess: true,
    })
    await payload.create({
      collection: 'articles',
      data: {
        title: 'Start in security',
        excerpt: 'Where to begin.',
        body: convertMarkdownToLexical({
          editorConfig: await editorConfigFactory.default({ config: payload.config }),
          markdown: 'Begin here.',
        }),
        topic: first.id,
        _status: 'published',
        publishedAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })
    expect((await listArticleTopics()).map((t) => t.slug)).toEqual([first.slug, later.slug])
    const [article] = await listBlogArticles()
    expect(article?.topic).toEqual({
      slug: 'cyber-security',
      name: 'Cyber security',
      art: 'network',
    })
    // No drawing of its own: the topic's.
    expect(article?.art).toBe('network')
  })
})
