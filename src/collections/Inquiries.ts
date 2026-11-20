import type { CollectionConfig } from 'payload'

import { isAdmin, isStaff, nobody } from '@/access'
import { hasRole } from '@/access/roles'
import { audit } from '@/modules/audit/audit'
import {
  FINDER_EXPERIENCE,
  FINDER_WHO,
  type FinderExperience,
  type FinderWho,
} from '@/modules/catalog/finder'
import {
  BATCH_TYPE_LABELS,
  BATCH_TYPES,
  FINDER_GOAL_LABELS,
  FINDER_GOALS,
  LEVEL_LABELS,
  LEVELS,
} from '@/modules/catalog/programmes'
import {
  ALL_INQUIRY_TYPES,
  FINDER_PLAN_TYPE,
  CAREER_REQUEST_TYPES,
  CURRENT_STATUSES,
  INQUIRY_STAGES,
  INTERVIEW_ROUNDS,
  PREFERRED_TIMES,
} from '@/modules/crm/rules'

const STAGE_LABELS: Record<(typeof INQUIRY_STAGES)[number], string> = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  enrolled: 'Enrolled',
  closed: 'Closed',
}

const TYPE_LABELS: Record<(typeof ALL_INQUIRY_TYPES)[number], string> = {
  question: 'Question',
  callback: 'Callback request',
  waitlist: 'Waitlist',
  notify: 'Notify when enrollment opens',
  mock_interview: 'Mock interview request',
  resume_review: 'Resume review request',
  roadmap: 'Roadmap PDF',
  offline_payment: 'Pay offline',
  finder_plan: 'Programme finder plan',
  class_visit: 'Visit a live class',
  seat_request: 'Free seat request',
}

const WHO_LABELS: Record<FinderWho, string> = {
  college: 'In college',
  graduate: 'A graduate',
  working: 'Working',
  job_seeking: 'Looking for a job',
}

const EXPERIENCE_LABELS: Record<FinderExperience, string> = {
  none: 'None yet',
  some: 'Some',
  in_field: 'Working in the field',
}

const readOnlySelect = (name: string, label: string, options: { value: string; label: string }[]) =>
  ({ name, type: 'select', label, options, admin: { readOnly: true } }) as const

const INTERVIEW_ROUND_LABELS: Record<(typeof INTERVIEW_ROUNDS)[number], string> = {
  technical: 'Technical',
  hr: 'HR',
  either: 'Either',
}

const isCareerRequest = (data: { type?: string } | undefined) =>
  (CAREER_REQUEST_TYPES as readonly string[]).includes(data?.type ?? '')

const CURRENT_STATUS_LABELS: Record<(typeof CURRENT_STATUSES)[number], string> = {
  working_professional: 'Working professional',
  working_it: 'Working in IT',
  graduate: 'Graduate',
  student: 'Student',
}

const PREFERRED_TIME_LABELS: Record<(typeof PREFERRED_TIMES)[number], string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
}

/**
 * Leads from the public site, worked through a simple pipeline by staff.
 * Created only by the site's validated form action — never through the API.
 */
export const Inquiries: CollectionConfig = {
  slug: 'inquiries',
  admin: {
    group: 'Leads',
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'course', 'preferredTime', 'stage', 'assignee', 'createdAt'],
    listSearchableFields: ['name', 'email', 'phone'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: '-createdAt',
  access: { create: nobody, read: isStaff, update: isStaff, delete: isAdmin },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, maxLength: 120 },
        // Required by every form except the programme finder's plan (email optional there, M23).
        { name: 'email', type: 'email' },
        { name: 'phone', type: 'text', maxLength: 32 },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'question',
          options: ALL_INQUIRY_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] })),
        },
        { name: 'course', type: 'relationship', relationTo: 'courses' },
        { name: 'batch', type: 'relationship', relationTo: 'batches' },
      ],
    },
    {
      // Answers from the home page's career-call form; other forms leave them empty.
      type: 'row',
      fields: [
        {
          name: 'currentStatus',
          type: 'select',
          label: 'Current status',
          options: CURRENT_STATUSES.map((value) => ({
            value,
            label: CURRENT_STATUS_LABELS[value],
          })),
          admin: { description: 'What they do now (career-call form on the home page).' },
        },
        {
          name: 'preferredTime',
          type: 'select',
          label: 'Preferred time to call',
          options: PREFERRED_TIMES.map((value) => ({ value, label: PREFERRED_TIME_LABELS[value] })),
          admin: { description: 'Part of the day in their own timezone (see Timezone below).' },
        },
      ],
    },
    {
      // Answers from the Career services page's request form (M31); other forms leave them empty.
      type: 'row',
      admin: { condition: (data) => isCareerRequest(data) },
      fields: [
        {
          name: 'targetRole',
          type: 'text',
          label: 'Role they are preparing for',
          maxLength: 120,
        },
        {
          name: 'interviewRound',
          type: 'select',
          label: 'Interview round',
          options: INTERVIEW_ROUNDS.map((value) => ({
            value,
            label: INTERVIEW_ROUND_LABELS[value],
          })),
          admin: { condition: (data) => data?.type === 'mock_interview' },
        },
        {
          name: 'resumeUrl',
          type: 'text',
          label: 'Resume link',
          maxLength: 500,
          admin: {
            condition: (data) => data?.type === 'resume_review',
            description: 'A link they shared (e.g. a cloud folder). Open it with care.',
          },
        },
      ],
    },
    {
      // The programme finder's answers and the plan it suggested (type "Programme finder plan", M23).
      name: 'finder',
      type: 'group',
      label: 'Programme finder',
      admin: {
        condition: (data) => data?.type === FINDER_PLAN_TYPE,
        description:
          'Their answers and the plan the finder suggested (programme and batch above). Nothing is sent automatically: send the plan on WhatsApp (the staff alert email has a ready-made message), then move the stage to Contacted.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            readOnlySelect(
              'who',
              'I am',
              FINDER_WHO.map((value) => ({ value, label: WHO_LABELS[value] })),
            ),
            readOnlySelect(
              'goal',
              'I want to',
              FINDER_GOALS.map((value) => ({ value, label: FINDER_GOAL_LABELS[value] })),
            ),
            readOnlySelect(
              'experience',
              'Experience',
              FINDER_EXPERIENCE.map((value) => ({ value, label: EXPERIENCE_LABELS[value] })),
            ),
            readOnlySelect(
              'schedule',
              'I prefer',
              BATCH_TYPES.map((value) => ({ value, label: BATCH_TYPE_LABELS[value] })),
            ),
          ],
        },
        {
          type: 'row',
          fields: [
            readOnlySelect(
              'level',
              'Suggested level',
              LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] })),
            ),
            readOnlySelect(
              'batchType',
              'Suggested batch type',
              BATCH_TYPES.map((value) => ({ value, label: BATCH_TYPE_LABELS[value] })),
            ),
            {
              name: 'correctedAt',
              type: 'date',
              label: 'Number corrected at',
              admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
            },
          ],
        },
      ],
    },
    {
      name: 'enrollment',
      type: 'relationship',
      relationTo: 'enrollments',
      admin: {
        readOnly: true,
        condition: (data) => !!data?.enrollment,
        description: 'The pending enrollment this learner wants to pay for offline.',
      },
    },
    { name: 'message', type: 'textarea', maxLength: 2000 },
    {
      type: 'row',
      fields: [
        { name: 'timezone', type: 'text', admin: { readOnly: true } },
        {
          name: 'sourcePage',
          type: 'text',
          admin: { readOnly: true, description: 'Page the form was sent from.' },
        },
      ],
    },
    {
      name: 'stage',
      type: 'select',
      required: true,
      defaultValue: 'new',
      index: true,
      options: INQUIRY_STAGES.map((value) => ({ value, label: STAGE_LABELS[value] })),
      admin: { position: 'sidebar' },
    },
    {
      name: 'assignee',
      type: 'relationship',
      relationTo: 'users',
      filterOptions: { role: { in: ['admin', 'staff'] } },
      admin: { position: 'sidebar' },
    },
    {
      name: 'notes',
      type: 'array',
      labels: { singular: 'Note', plural: 'Follow-up notes' },
      fields: [
        { name: 'note', type: 'textarea', required: true },
        {
          type: 'row',
          fields: [
            {
              name: 'author',
              type: 'relationship',
              relationTo: 'users',
              admin: { readOnly: true },
            },
            {
              name: 'at',
              type: 'date',
              admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
            },
          ],
        },
      ],
    },
    {
      type: 'collapsible',
      label: 'Consent',
      admin: { initCollapsed: true, position: 'sidebar' },
      fields: [
        { name: 'consentAt', type: 'date', required: true, admin: { readOnly: true } },
        { name: 'consentText', type: 'textarea', required: true, admin: { readOnly: true } },
      ],
    },
    { name: 'ipHash', type: 'text', index: true, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [
      ({ data, req }) => {
        // Stamp who wrote each new follow-up note, and when.
        data.notes = (data.notes ?? []).map((note: { author?: unknown; at?: string }) =>
          note.at ? note : { ...note, author: req.user?.id, at: new Date().toISOString() },
        )
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation === 'update' && previousDoc?.stage !== doc.stage) {
          await audit({
            req,
            action: 'inquiry.stage_changed',
            entity: { type: 'inquiries', id: doc.id },
            before: { stage: previousDoc?.stage },
            after: { stage: doc.stage },
          })
        }
        return doc
      },
    ],
  },
}
