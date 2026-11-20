import type { Access, CollectionConfig, PayloadRequest, Where } from 'payload'

import { isStaff, staffOnlyField } from '@/access'
import { teachingScope } from '@/access/instructor'
import { learnerScope } from '@/access/learner'
import { hasRole } from '@/access/roles'
import { textList } from '@/fields'
import {
  BUNNY_VIDEO_ID,
  type ChapterProblem,
  chapterProblem,
  LESSON_STATUSES,
  LESSON_VIDEO_TYPES,
  type LessonChapter,
  MAX_NOTE_PAGES,
  NOTE_PAGE_TYPES,
  VIDEO_PROVIDERS,
} from '@/modules/learning/rules'

/**
 * Staff see every lesson. Instructors see the lessons of the courses they
 * teach (drafts too); learners see published lessons of the courses they have
 * a confirmed or completed enrolment in. Whether a learner may PLAY a lesson
 * (paused for an overdue instalment, recording period over) is decided by
 * the lessons service before any playback link is issued, never by this rule.
 */
const readLessons: Access = async ({ req }): Promise<boolean | Where> => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  const [learning, teaching] = await Promise.all([learnerScope(req), teachingScope(req)])
  const or: Where[] = []
  if (teaching.courseIds.length) or.push({ course: { in: teaching.courseIds } })
  if (learning.courseIds.length)
    or.push({ and: [{ course: { in: learning.courseIds } }, { status: { equals: 'published' } }] })
  return or.length ? { or } : false
}

const CHAPTER_MESSAGES: Record<ChapterProblem, string> = {
  first_not_at_start: 'The first chapter must start at 0 seconds.',
  not_in_order: 'Each chapter must start after the one before it.',
  past_end: 'Every chapter must start before the video ends.',
}

const idOf = (value: unknown): number | null =>
  typeof value === 'number' ? value : ((value as { id?: number } | null)?.id ?? null)

/**
 * A recorded lesson: one video in a programme phase, with chapters, a summary
 * and what the learner will be able to do. The video is either a file in the
 * private bucket (local provider: development, tests, small sites) or a Bunny
 * Stream video; either way it plays only through short-lived signed links
 * after an access check, and the reference itself is staff-only.
 */
export const Lessons: CollectionConfig = {
  slug: 'lessons',
  labels: { singular: 'Lesson', plural: 'Lessons' },
  admin: {
    group: 'Learning',
    useAsTitle: 'title',
    defaultColumns: ['title', 'course', 'phase', 'order', 'provider', 'status'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'Recorded lessons per programme phase. Enrolled learners watch them through links that expire within minutes; a video never gets a public address.',
  },
  defaultSort: 'order',
  access: { read: readLessons, create: isStaff, update: isStaff, delete: isStaff },
  indexes: [{ fields: ['course', 'phase', 'order'] }],
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'course',
          type: 'relationship',
          relationTo: 'courses',
          required: true,
          index: true,
          label: 'Programme',
        },
        {
          name: 'phase',
          type: 'number',
          required: true,
          min: 1,
          max: 20,
          admin: { description: 'Phase number in the programme: 1 = its first phase.' },
          validate: async (
            value: unknown,
            { data, req }: { data: { course?: unknown }; req: PayloadRequest },
          ) => {
            if (!Number.isInteger(value) || (value as number) < 1) return 'Enter a phase number.'
            const courseId = idOf(data?.course)
            if (!courseId) return true
            const course = await req.payload
              .findByID({ collection: 'courses', id: courseId, depth: 0, overrideAccess: true })
              .catch(() => null)
            const count = course?.phases?.length ?? 0
            if (!count) return 'This programme has no phases yet. Add them to the programme first.'
            return (value as number) <= count || `This programme has ${count} phases.`
          },
        },
        {
          name: 'order',
          type: 'number',
          required: true,
          min: 1,
          max: 200,
          defaultValue: 1,
          admin: { description: 'Position within the phase: 1 = first lesson.' },
        },
      ],
    },
    { name: 'title', type: 'text', required: true, maxLength: 140 },
    {
      name: 'summary',
      type: 'textarea',
      required: true,
      maxLength: 1200,
      admin: { description: 'Shown as "About this lesson".' },
    },
    textList('outcomes', {
      label: 'You’ll be able to',
      itemLabel: 'Outcome',
      description: 'What the learner can do after this lesson, one per line.',
    }),
    {
      name: 'durationSeconds',
      type: 'number',
      required: true,
      min: 1,
      max: 6 * 3600,
      label: 'Video length (seconds)',
      admin: { description: 'E.g. 34 min 10 s = 2050.' },
    },
    {
      name: 'chapters',
      type: 'array',
      labels: { singular: 'Chapter', plural: 'Chapters' },
      admin: { description: 'In order; the first starts at 0 seconds.', initCollapsed: false },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'title', type: 'text', required: true, maxLength: 100 },
            {
              name: 'startSeconds',
              type: 'number',
              required: true,
              min: 0,
              label: 'Starts at (seconds)',
            },
          ],
        },
      ],
      validate: (
        rows: unknown,
        { siblingData }: { siblingData: { durationSeconds?: number | null } },
      ) => {
        if (!Array.isArray(rows) || !siblingData.durationSeconds) return true
        const problem = chapterProblem(rows as LessonChapter[], siblingData.durationSeconds)
        return problem ? CHAPTER_MESSAGES[problem] : true
      },
    },
    {
      name: 'provider',
      type: 'select',
      required: true,
      defaultValue: 'local',
      label: 'Video host',
      options: VIDEO_PROVIDERS.map((value) => ({
        value,
        label: { local: 'This site’s private storage', bunny: 'Bunny Stream' }[value],
      })),
      admin: {
        position: 'sidebar',
        description:
          'Bunny Stream needs BUNNY_STREAM_LIBRARY_ID and BUNNY_STREAM_TOKEN_KEY on the server.',
      },
    },
    {
      name: 'video',
      type: 'upload',
      relationTo: 'documents',
      label: 'Video file',
      filterOptions: { mimeType: { in: [...LESSON_VIDEO_TYPES] } },
      access: { read: staffOnlyField },
      admin: {
        condition: (data) => data?.provider !== 'bunny',
        description: 'MP4 or WebM. Stored privately; learners only ever get a link that expires.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: { provider?: string } }) =>
        siblingData.provider === 'bunny' || !!value || 'Upload the video file.',
    },
    {
      name: 'bunnyVideoId',
      type: 'text',
      label: 'Bunny Stream video id',
      access: { read: staffOnlyField },
      admin: {
        condition: (data) => data?.provider === 'bunny',
        description: 'The video’s GUID from the Bunny Stream library.',
      },
      validate: (value: unknown, { siblingData }: { siblingData: { provider?: string } }) =>
        siblingData.provider !== 'bunny' ||
        (typeof value === 'string' && BUNNY_VIDEO_ID.test(value.trim())) ||
        'Enter the video’s id, e.g. 3f2b8c1e-…',
    },
    {
      name: 'notes',
      type: 'array',
      label: 'Notes pages',
      labels: { singular: 'Page', plural: 'Pages' },
      maxRows: MAX_NOTE_PAGES,
      // The file references are staff-only: learners get each page only as a
      // watermarked image through a link that expires within minutes (M30, D95).
      access: { read: staffOnlyField },
      admin: {
        initCollapsed: true,
        description:
          'The lesson notes as page images (PNG, JPEG or WebP), in order — export your PDF as one image per page, about 1200 px wide. Stored privately; learners read them in the Notes tab with their name and student ID stamped on every page, and never get a file.',
      },
      fields: [
        {
          name: 'image',
          type: 'upload',
          relationTo: 'documents',
          required: true,
          label: 'Page image',
          filterOptions: { mimeType: { in: [...NOTE_PAGE_TYPES] } },
          validate: async (value: unknown, { req }: { req: PayloadRequest }) => {
            const id = idOf(value)
            if (!id) return 'Upload the page image.'
            const file = await req.payload
              .findByID({ collection: 'documents', id, depth: 0, overrideAccess: true })
              .catch(() => null)
            return (
              (!!file?.mimeType &&
                (NOTE_PAGE_TYPES as readonly string[]).includes(file.mimeType)) ||
              'A notes page must be a PNG, JPEG or WebP image.'
            )
          },
        },
        {
          name: 'text',
          type: 'textarea',
          maxLength: 4000,
          label: 'What the page says (for screen readers)',
          admin: {
            description:
              'Optional, but needed by learners who use a screen reader: the page’s text, read out instead of the image.',
          },
        },
      ],
    },
    {
      name: 'practiceUnits',
      type: 'relationship',
      relationTo: 'class-units',
      hasMany: true,
      label: 'Assignment (practice units)',
      filterOptions: ({ data }) => {
        const course = idOf(data?.course)
        return course ? { course: { equals: course } } : false
      },
      admin: {
        description:
          'What the lesson’s Assignment tab opens. Add one unit per level at most: each learner gets the first one their batch has.',
      },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'published',
      options: LESSON_STATUSES.map((value) => ({
        value,
        label: { draft: 'Draft', published: 'Published' }[value],
      })),
      admin: { position: 'sidebar' },
    },
  ],
}
