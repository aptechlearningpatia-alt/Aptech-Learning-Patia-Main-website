import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { Payload } from 'payload'

/**
 * SAMPLE content pages, guides, stories, banners and FAQs for development.
 * Policy texts are placeholders and must be replaced with approved wording
 * before launch (SPEC D12). Existing documents are never overwritten.
 */

const SAMPLE_NOTE =
  '> **Sample text for development.** Replace this page with your approved wording before launch.'

// The About page is built in code (/about, M31); its slug is reserved for pages.
const pages: {
  slug: string
  title: string
  kind: 'policy'
  summary: string
  markdown: string
}[] = [
  {
    slug: 'privacy',
    title: 'Privacy policy',
    kind: 'policy',
    summary: 'What we collect, why, how long we keep it and how to ask us to delete it.',
    markdown: `${SAMPLE_NOTE}

## What we collect

When you send an inquiry or book a demo we collect your name, email, phone (if given), the course you asked about and your message. We record that you agreed to be contacted and when.

## Why

Only to answer your request, run the demo you booked and, if you enroll, deliver the course.

## How long we keep it

Inquiries and demo bookings are kept for up to 24 months, then deleted.

## Your rights

You can ask to see, correct or delete your data at any time from the [contact page](/contact).`,
  },
  {
    slug: 'terms',
    title: 'Terms of use',
    kind: 'policy',
    summary: 'The rules for using this website and our live classes.',
    markdown: `${SAMPLE_NOTE}

## Using this site

Course details, fees and schedules are kept up to date, but can change. The course page always shows the current version.

## Classes

Class links are personal. Recordings, where included, are for enrolled learners only.`,
  },
  {
    slug: 'refund-policy',
    title: 'Refund policy',
    kind: 'policy',
    summary: 'When and how fees are refunded.',
    markdown: `${SAMPLE_NOTE}

## Before the batch starts

Cancel up to 7 days before the first class for a full refund.

## After the batch starts

Ask within the first two classes for a refund minus the classes already held.

## How refunds are paid

Refunds go back to the original payment method within 7 working days of approval.`,
  },
  {
    slug: 'referral-terms',
    title: 'Referral terms',
    kind: 'policy',
    summary: 'How referrals are counted and rewarded.',
    markdown: `${SAMPLE_NOTE}

## When a referral counts

A referral qualifies after the person you referred has paid and their refund window has passed.

## What doesn't count

Self-referrals, duplicate accounts and refunded enrollments.`,
  },
]

const articles: {
  slug: string
  title: string
  excerpt: string
  subject: string
  author: string
  related: string[]
  markdown: string
}[] = [
  {
    slug: 'python-or-javascript-first',
    title: 'Python or JavaScript: which should you learn first?',
    excerpt:
      'Both are good first languages. Choose by what you want to build in your first six months.',
    subject: 'programming-foundations',
    author: 'neha-kulkarni',
    related: ['python-programming-foundations', 'javascript-essentials'],
    markdown: `If you want to work with **data** — spreadsheets, analysis, machine learning — start with Python. If you want to build **websites and apps**, start with JavaScript.

## What matters more than the language

- Writing a little code every day.
- Finishing small projects instead of collecting tutorials.
- Learning to read error messages.

## A simple rule

Pick the language that lets you build something you care about within a month. You can learn the other one later; the second language is always faster.`,
  },
  {
    slug: 'switching-careers-into-data',
    title: 'Switching careers into data: a realistic plan',
    excerpt:
      'What to learn, in what order, and how long it usually takes when you study around a job.',
    subject: 'data-and-ai',
    author: 'ananya-rao',
    related: ['sql-for-data-analysis', 'python-with-machine-learning'],
    markdown: `Most people who move into data analysis do it in three steps: SQL, Python, then analysis projects that show how they think.

## 1. SQL first

SQL is the tool most analysts use every day. Five weeks of steady practice gets you comfortable with joins and aggregations.

## 2. Python for data

pandas and plotting let you clean data and tell a story with it.

## 3. A portfolio

Two or three projects on real datasets, each with a clear write-up, matter more than certificates.

## How long it takes

Studying 6–8 hours a week, expect six to nine months before you are ready to apply. There are no guarantees, but steady practice makes the biggest difference.`,
  },
  {
    slug: 'how-our-live-classes-work',
    title: 'How our live classes work',
    excerpt: 'What a typical week looks like, from the live session to practice and feedback.',
    subject: 'web-development',
    author: 'rohan-mehta',
    related: ['full-stack-web-development'],
    markdown: `Every class is live. The instructor explains, writes code with you and answers questions as they come up.

## Each week

1. Live classes on your batch's days.
2. Practice tasks between classes.
3. Written feedback on assignments.

## If you miss a class

Watch the recording (where included) and bring your questions to the next session or the discussion channel.`,
  },
]

const stories = [
  {
    learnerName: 'Priya Sharma',
    course: 'sql-for-data-analysis',
    headline: 'From accounts assistant to writing SQL every day',
    startingPoint:
      'Commerce graduate working in accounts; comfortable with Excel, never written code.',
    story:
      'The weekend batch fitted around work. By week three I was answering questions at work with SQL instead of pivot tables.',
    project: 'An analysis of a year of e-commerce orders with five clear insights.',
  },
  {
    learnerName: 'Arjun Nair',
    course: 'full-stack-web-development',
    headline: 'A third-year B.Tech student ships his first full-stack app',
    startingPoint: 'B.Tech student who knew some C from college.',
    story:
      'Building four projects in order made the hard parts feel normal. The code reviews taught me more than any video.',
    project: 'A deployed task manager with login, built with React and Node.js.',
  },
  {
    learnerName: 'Meera Iyer',
    course: 'python-programming-foundations',
    headline: 'Learning to code at 34, one evening at a time',
    startingPoint: 'School teacher curious about programming.',
    story:
      'I was nervous about being the oldest in the batch. Nobody cared; everyone was there to learn.',
    project: 'A command-line expense tracker that I still use.',
  },
]

// One sample notice, so staff can see where notices appear (above the home page's hero).
const banners: { message: string; linkLabel: string; url?: string; course?: string }[] = [
  {
    message: 'Not sure where to start? Try a free live demo class.',
    url: '/programmes',
    linkLabel: 'See the programmes',
  },
]

const faqs = [
  {
    question: 'Do I need any experience?',
    answer:
      'Not for beginner courses. Each course page lists exactly what you need before you start.',
  },
  {
    question: 'Are classes live or recorded?',
    answer:
      'Every class is live. Many courses also include recordings for a set period, shown on the course page.',
  },
  {
    question: 'Can I study while working or in college?',
    answer:
      'Yes. Most batches run in the evening or at weekends; times are shown in your timezone.',
  },
  {
    question: 'Do you guarantee a job?',
    answer:
      'No. We teach practical skills and help you build projects; we do not promise jobs or salaries.',
  },
]

async function idBySlug(
  payload: Payload,
  collection: 'courses' | 'subjects' | 'instructors',
  slug: string,
) {
  const { docs } = await payload.find({
    collection,
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return docs[0]?.id
}

export async function seedContent(payload: Payload): Promise<void> {
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const richText = (markdown: string) => convertMarkdownToLexical({ editorConfig, markdown })
  const counts = { pages: 0, articles: 0, stories: 0, banners: 0 }

  for (const page of pages) {
    const exists = await payload.count({
      collection: 'pages',
      where: { slug: { equals: page.slug } },
      overrideAccess: true,
    })
    if (exists.totalDocs) continue
    await payload.create({
      collection: 'pages',
      data: {
        title: page.title,
        slug: page.slug,
        kind: page.kind,
        summary: page.summary,
        body: richText(page.markdown),
        _status: 'published',
      },
      overrideAccess: true,
    })
    counts.pages++
  }

  for (const article of articles) {
    const exists = await payload.count({
      collection: 'articles',
      where: { slug: { equals: article.slug } },
      overrideAccess: true,
    })
    if (exists.totalDocs) continue
    const related = (
      await Promise.all(article.related.map((slug) => idBySlug(payload, 'courses', slug)))
    ).filter((id): id is number => typeof id === 'number')
    await payload.create({
      collection: 'articles',
      data: {
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        body: richText(article.markdown),
        subject: await idBySlug(payload, 'subjects', article.subject),
        author: await idBySlug(payload, 'instructors', article.author),
        relatedCourses: related,
        _status: 'published',
      },
      overrideAccess: true,
    })
    counts.articles++
  }

  for (const story of stories) {
    const exists = await payload.count({
      collection: 'stories',
      where: { headline: { equals: story.headline } },
      overrideAccess: true,
    })
    if (exists.totalDocs) continue
    await payload.create({
      collection: 'stories',
      data: {
        ...story,
        course: await idBySlug(payload, 'courses', story.course),
        isSample: true,
        consent: { story: true, name: true, date: new Date().toISOString(), record: 'Sample data' },
        _status: 'published',
      },
      overrideAccess: true,
    })
    counts.stories++
  }

  if (!(await payload.count({ collection: 'banners', overrideAccess: true })).totalDocs) {
    for (const [order, banner] of banners.entries()) {
      await payload.create({
        collection: 'banners',
        data: {
          message: banner.message,
          linkLabel: banner.linkLabel,
          url: banner.url,
          course: banner.course ? await idBySlug(payload, 'courses', banner.course) : undefined,
          active: true,
          order,
        },
        overrideAccess: true,
      })
      counts.banners++
    }
  }

  const settings = await payload.findGlobal({ slug: 'site-settings', overrideAccess: true })
  if (!settings.faqs?.length) {
    await payload.updateGlobal({ slug: 'site-settings', data: { faqs }, overrideAccess: true })
  }

  payload.logger.info(
    `Seed: content — ${counts.pages} pages, ${counts.articles} articles, ${counts.stories} stories, ${counts.banners} banners created`,
  )
}
