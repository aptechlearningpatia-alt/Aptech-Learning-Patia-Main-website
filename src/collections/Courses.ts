import type { CollectionConfig } from 'payload'

import { isStaff, isStaffOrPublished, staffOnlyField } from '@/access'
import { seoFields, slugField, textList } from '@/fields'
import { AUDIENCES, COURSE_LEVELS } from '@/modules/catalog/labels'
import {
  PHASE_KINDS,
  PROGRAMME_ART_LABELS,
  PROGRAMME_ARTS,
} from '@/modules/catalog/programmes'
import { buildSearchText } from '@/modules/catalog/search'
import { SUBJECT_TONES } from '@/modules/catalog/tones'
import { invalidateOnChange } from '@/lib/cache'

const capitalise = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

/**
 * A programme (D61; stored as a course) is *what* is taught: its levels and
 * phases, syllabus, outcomes and certificate rules. *When* and *for how much*
 * lives on its batches, so one syllabus serves many batches. A course without
 * phases is an older single-level course.
 */
export const Courses: CollectionConfig = {
  slug: 'courses',
  labels: { singular: 'Programme', plural: 'Programmes' },
  admin: {
    group: 'Catalog',
    useAsTitle: 'title',
    defaultColumns: ['title', 'shortName', 'tone', '_status', 'updatedAt'],
  },
  versions: { drafts: true, maxPerDoc: 20 },
  access: { read: isStaffOrPublished, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Overview',
          description: 'Is this course right for me?',
          fields: [
            { name: 'title', type: 'text', required: true },
            {
              name: 'overview',
              type: 'textarea',
              required: true,
              admin: {
                description: 'Two or three sentences shown on cards and at the top of the page.',
              },
            },
            { name: 'poster', type: 'upload', relationTo: 'media' },
            {
              type: 'row',
              fields: [
                {
                  name: 'category',
                  type: 'relationship',
                  relationTo: 'categories',
                  required: true,
                },
                { name: 'subject', type: 'relationship', relationTo: 'subjects', required: true },
                { name: 'level', type: 'select', required: true, options: [...COURSE_LEVELS] },
              ],
            },
            {
              name: 'audiences',
              type: 'select',
              hasMany: true,
              required: true,
              options: [...AUDIENCES],
            },
            {
              name: 'audienceNote',
              type: 'textarea',
              admin: {
                description: 'Who this is for, and who should take a foundation course first.',
              },
            },
            textList('prerequisites', { label: 'Prerequisites', itemLabel: 'Prerequisite' }),
            textList('requiredTools', {
              label: 'Required tools',
              itemLabel: 'Tool',
              description: 'Laptop specs, software, accounts.',
            }),
            textList('outcomes', {
              label: 'Learning outcomes',
              itemLabel: 'Outcome',
              minRows: 1,
              description: 'Specific skills a learner will have at the end.',
            }),
          ],
        },
        {
          label: 'Programme',
          description: 'Colour, levels and phases shown on the programme pages.',
          fields: [
            {
              type: 'row',
              fields: [
                {
                  name: 'shortName',
                  type: 'text',
                  maxLength: 24,
                  admin: { description: 'For tight spaces, e.g. "AI & ML".' },
                },
                {
                  name: 'tone',
                  type: 'select',
                  options: SUBJECT_TONES.map((value) => ({ value, label: capitalise(value) })),
                  admin: { description: 'The programme colour.' },
                },
                {
                  name: 'art',
                  type: 'select',
                  options: PROGRAMME_ARTS.map((value) => ({ value, label: PROGRAMME_ART_LABELS[value] })),
                  admin: { description: 'Illustration on cards and at the top of the page.' },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'finderGoalTitle',
                  type: 'text',
                  maxLength: 40,
                  label: 'Programme finder: “I want to…” answer',
                  admin: {
                    description:
                      'e.g. "Work with AI". People who pick it are suggested this programme. Empty: the short name.',
                  },
                },
                {
                  name: 'finderGoalLine',
                  type: 'text',
                  maxLength: 80,
                  label: 'Line under the answer',
                  admin: { description: 'e.g. "Build models and LLM-powered tools". Empty: the tagline.' },
                },
              ],
            },
            {
              name: 'fullName',
              type: 'text',
              admin: { description: 'e.g. "AI & Machine Learning Career Accelerator".' },
            },
            {
              name: 'headline',
              type: 'text',
              maxLength: 90,
              admin: { description: 'The big line at the top of the programme page.' },
            },
            {
              name: 'tagline',
              type: 'text',
              maxLength: 120,
              admin: { description: 'One line on programme cards.' },
            },
            textList('careerPaths', {
              label: 'Career paths',
              itemLabel: 'Role',
              description: 'Roles the programme prepares learners for. Never promise a job.',
            }),
            {
              name: 'phases',
              type: 'array',
              labels: { singular: 'Phase', plural: 'Phases' },
              admin: {
                description:
                  'In teaching order. A phase is part of a level when it has weeks for that level.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'kind',
                      type: 'select',
                      required: true,
                      options: PHASE_KINDS.map((value) => ({ value, label: capitalise(value) })),
                    },
                    { name: 'title', type: 'text', required: true },
                  ],
                },
                {
                  name: 'outcome',
                  type: 'textarea',
                  required: true,
                  admin: { description: 'What the learner can do after this phase.' },
                },
                {
                  name: 'weeks',
                  type: 'group',
                  admin: {
                    description:
                      'Weeks at each level. Leave a level empty when the phase is not part of it.',
                  },
                  fields: [
                    {
                      type: 'row',
                      fields: [
                        { name: 'beginner', label: 'Internship', type: 'number', min: 1, max: 52 },
                        {
                          name: 'intermediate',
                          type: 'number',
                          min: 1,
                          max: 52,
                        },
                        { name: 'advanced', type: 'number', min: 1, max: 52 },
                      ],
                    },
                  ],
                },
                textList('skills', { label: 'Skills', itemLabel: 'Skill' }),
                {
                  name: 'topics',
                  type: 'array',
                  labels: { singular: 'Topic', plural: 'Topics' },
                  fields: [
                    {
                      type: 'row',
                      fields: [
                        { name: 'title', type: 'text', required: true },
                        { name: 'detail', type: 'text' },
                      ],
                    },
                  ],
                },
                {
                  name: 'project',
                  type: 'text',
                  required: true,
                  admin: { description: 'The mentor-reviewed project at the end of the phase.' },
                },
                { name: 'whyItMatters', type: 'textarea' },
              ],
            },
            {
              name: 'labs',
              type: 'array',
              labels: { singular: 'Lab', plural: 'Labs' },
              admin: { description: 'Hands-on labs. The first one is shown on the homepage.' },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'name', type: 'text', required: true },
                    { name: 'summary', type: 'text', required: true },
                  ],
                },
                textList('tags', { label: 'Tags', itemLabel: 'Tag' }),
              ],
            },
          ],
        },
        {
          label: 'Curriculum',
          description: 'What will I learn and how do classes work?',
          fields: [
            {
              name: 'modules',
              type: 'array',
              labels: { singular: 'Module', plural: 'Modules' },
              admin: { description: 'The syllabus, in teaching order.' },
              fields: [
                { name: 'title', type: 'text', required: true },
                { name: 'summary', type: 'textarea' },
                textList('topics', { label: 'Topics', itemLabel: 'Topic' }),
              ],
            },
            {
              name: 'projects',
              type: 'array',
              labels: { singular: 'Project', plural: 'Projects' },
              fields: [
                { name: 'title', type: 'text', required: true },
                { name: 'description', type: 'textarea', required: true },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'teachingHours', type: 'number', min: 1, required: true },
                { name: 'durationWeeks', type: 'number', min: 1, required: true },
                {
                  name: 'weeklyPracticeHours',
                  type: 'number',
                  min: 0,
                  admin: { description: 'Expected self-practice per week.' },
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'language',
                  type: 'select',
                  required: true,
                  defaultValue: 'english',
                  options: [
                    { label: 'English', value: 'english' },
                    { label: 'Hindi', value: 'hindi' },
                  ],
                },
                {
                  name: 'deliveryMode',
                  type: 'select',
                  required: true,
                  defaultValue: 'live_online',
                  options: [{ label: 'Live online', value: 'live_online' }],
                  admin: { description: 'Classroom and hybrid come later (R3).' },
                },
              ],
            },
            {
              name: 'support',
              type: 'textarea',
              admin: {
                description:
                  'Assignments, instructor feedback, doubt support — only what is really offered.',
              },
            },
            {
              name: 'recordings',
              type: 'group',
              fields: [
                { name: 'available', type: 'checkbox', defaultValue: false },
                {
                  name: 'accessDays',
                  type: 'number',
                  min: 1,
                  admin: {
                    condition: (_, sibling) => !!sibling?.available,
                    description: 'How long students can watch recordings after the batch ends.',
                  },
                },
              ],
            },
            {
              name: 'sampleLesson',
              type: 'group',
              fields: [
                { name: 'title', type: 'text' },
                { name: 'videoUrl', type: 'text', admin: { description: 'YouTube/Vimeo link.' } },
              ],
            },
            {
              name: 'instructors',
              type: 'relationship',
              relationTo: 'instructors',
              hasMany: true,
              admin: { description: 'Lead instructors. Each batch can also name its own.' },
            },
          ],
        },
        {
          label: 'Certificate & FAQ',
          fields: [
            {
              name: 'certificate',
              type: 'group',
              fields: [
                {
                  name: 'type',
                  type: 'select',
                  required: true,
                  defaultValue: 'institute_completion',
                  options: [
                    { label: 'Institute completion certificate', value: 'institute_completion' },
                    { label: 'Prepares for an external certification', value: 'external_prep' },
                    { label: 'No certificate', value: 'none' },
                  ],
                },
                {
                  name: 'issuer',
                  type: 'text',
                  admin: {
                    description:
                      'Who issues it. For external exams, name the exam body — we do not issue it.',
                  },
                },
                {
                  name: 'requirements',
                  type: 'textarea',
                  admin: { description: 'e.g. 80% attendance, all assignments, final project.' },
                },
              ],
            },
            {
              name: 'faqs',
              type: 'array',
              labels: { singular: 'FAQ', plural: 'FAQs' },
              fields: [
                { name: 'question', type: 'text', required: true },
                { name: 'answer', type: 'textarea', required: true },
              ],
            },
          ],
        },
        {
          label: 'Batches',
          fields: [
            {
              name: 'batches',
              type: 'join',
              collection: 'batches',
              on: 'course',
              defaultSort: 'startDate',
              admin: { defaultColumns: ['code', 'startDate', 'status', 'feePaise'] },
            },
          ],
        },
        {
          label: 'SEO & search',
          fields: [
            seoFields,
            {
              name: 'searchKeywords',
              type: 'textarea',
              admin: {
                description:
                  'Extra words people might search for, e.g. "JS, frontend" or "ML, AI, data science".',
              },
            },
          ],
        },
      ],
    },
    // /courses/compare is a fixed address (it redirects to the programmes, D98).
    slugField('title', ['compare']),
    {
      name: 'order',
      type: 'number',
      defaultValue: 0,
      admin: { position: 'sidebar', description: 'Position in programme lists (lower first).' },
    },
    {
      // Built automatically for site search; never shown or edited.
      name: 'searchText',
      type: 'textarea',
      access: { read: staffOnlyField, create: () => false, update: () => false },
      admin: { hidden: true },
    },
  ],
  hooks: {
    ...invalidateOnChange('catalog'),
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const merged = { ...originalDoc, ...data }
        const name = async (collection: 'subjects' | 'categories', ref: unknown) => {
          const id = typeof ref === 'object' && ref ? (ref as { id: number }).id : ref
          if (typeof id !== 'number') return null
          const doc = await req.payload
            .findByID({ collection, id, depth: 0, overrideAccess: true, req })
            .catch(() => null)
          return doc?.name ?? null
        }
        data.searchText = buildSearchText(merged, {
          subject: await name('subjects', merged.subject),
          category: await name('categories', merged.category),
        })
        return data
      },
    ],
  },
}
