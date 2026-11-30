import type { Field, GlobalConfig } from 'payload'

import { isPublic, isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { invalidateGlobalOnChange } from '@/lib/cache'
import { audit } from '@/modules/audit/audit'
import {
  SERVICE_ACTIONS,
  SERVICE_ACTION_LABELS,
  SERVICE_ICON_KEYS,
} from '@/modules/content/page-content'

const HIGHLIGHT_HINT = 'Put *stars* around words to show them in the accent colour.'

/** A "Show this section" switch: off hides the section on the site. */
const shown = (label: string): Field => ({
  name: 'show',
  type: 'checkbox',
  defaultValue: true,
  label: `Show ${label}`,
})

const titleAndLede = (titleHint?: string): Field[] => [
  {
    type: 'row',
    fields: [
      { name: 'title', type: 'text', admin: { description: titleHint } },
      { name: 'lede', type: 'textarea', label: 'Text under the title' },
    ],
  },
]

/**
 * The words of the home and About pages (D141): staff change them here
 * without a code change. An empty field shows the built-in text; a section
 * whose switch is off is left out of the page. Courses, batches, mentors and
 * contact details come from their own collections and Site settings.
 */
export const PageContent: GlobalConfig = {
  slug: 'page-content',
  label: 'Page content',
  admin: {
    group: 'Content',
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
    description:
      'The words on the home and About pages. Leave a field empty to show the built-in text.',
  },
  access: { read: isPublic, update: isStaff },
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          name: 'home',
          label: 'Home page',
          fields: [
            {
              name: 'hero',
              type: 'group',
              label: 'Top of the page',
              admin: {
                description:
                  'The courses on the first screen are chosen in Site settings → Home page courses.',
              },
              fields: [
                { name: 'badge', type: 'text', label: 'Small label above the title' },
                {
                  name: 'title',
                  type: 'text',
                  admin: {
                    description: `The course names cycle after it, e.g. "Get *job-ready* in". ${HIGHLIGHT_HINT}`,
                  },
                },
                {
                  name: 'lede',
                  type: 'textarea',
                  label: 'Text under the title',
                  admin: { description: '{count} is replaced by the number of live courses.' },
                },
              ],
            },
            {
              name: 'services',
              type: 'group',
              label: 'Career services',
              fields: [
                shown('career services'),
                ...titleAndLede(),
                {
                  name: 'cards',
                  type: 'array',
                  maxRows: 6,
                  labels: { singular: 'Service', plural: 'Services' },
                  admin: { initCollapsed: true },
                  fields: [
                    {
                      type: 'row',
                      fields: [
                        { name: 'title', type: 'text', required: true },
                        {
                          name: 'when',
                          type: 'text',
                          label: 'Small label, e.g. "Before interviews"',
                        },
                      ],
                    },
                    { name: 'body', type: 'textarea', required: true },
                    { name: 'get', type: 'text', label: 'What you get' },
                    {
                      type: 'row',
                      fields: [
                        {
                          name: 'action',
                          type: 'select',
                          required: true,
                          defaultValue: 'advisor',
                          options: SERVICE_ACTIONS.map((value) => ({
                            value,
                            label: SERVICE_ACTION_LABELS[value],
                          })),
                        },
                        {
                          name: 'icon',
                          type: 'select',
                          defaultValue: 'counselling',
                          options: SERVICE_ICON_KEYS.map((value) => ({
                            value,
                            label: value.charAt(0).toUpperCase() + value.slice(1),
                          })),
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: 'how',
              type: 'group',
              label: 'How it works',
              fields: [
                shown('how it works'),
                ...titleAndLede(),
                {
                  name: 'steps',
                  type: 'array',
                  maxRows: 6,
                  labels: { singular: 'Step', plural: 'Steps' },
                  admin: { initCollapsed: true },
                  fields: [
                    { name: 'title', type: 'text', required: true },
                    { name: 'body', type: 'textarea', required: true },
                  ],
                },
                { name: 'button', type: 'text', label: 'Button under the steps' },
              ],
            },
            {
              name: 'faq',
              type: 'group',
              label: 'FAQs',
              fields: [
                shown('FAQs'),
                { name: 'title', type: 'text' },
                {
                  name: 'items',
                  type: 'array',
                  labels: { singular: 'Question', plural: 'Questions' },
                  admin: {
                    initCollapsed: true,
                    description:
                      'In an answer, {levels} is replaced by the level lengths and {batches} by the batch days and times, from the live courses.',
                  },
                  fields: [
                    { name: 'question', type: 'text', required: true },
                    { name: 'answer', type: 'textarea', required: true },
                  ],
                },
              ],
            },
          ],
        },
        {
          name: 'about',
          label: 'About page',
          fields: [
            {
              name: 'title',
              type: 'text',
              label: 'Title at the top',
              admin: { description: HIGHLIGHT_HINT },
            },
            {
              name: 'beliefs',
              type: 'group',
              label: 'How we teach',
              fields: [
                shown('how we teach'),
                { name: 'title', type: 'text' },
                {
                  name: 'items',
                  type: 'array',
                  maxRows: 8,
                  labels: { singular: 'Belief', plural: 'Beliefs' },
                  admin: { initCollapsed: true },
                  fields: [
                    { name: 'title', type: 'text', required: true },
                    { name: 'body', type: 'textarea', required: true },
                  ],
                },
              ],
            },
            {
              name: 'week',
              type: 'group',
              label: 'A typical week',
              admin: { description: 'Days and times come from the live batches.' },
              fields: [shown('a typical week')],
            },
            {
              name: 'promise',
              type: 'group',
              label: 'Our promise',
              fields: [
                shown('our promise'),
                { name: 'title', type: 'text' },
                {
                  name: 'items',
                  type: 'array',
                  maxRows: 8,
                  labels: { singular: 'Promise', plural: 'Promises' },
                  fields: [{ name: 'text', type: 'text', required: true }],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    afterChange: [
      invalidateGlobalOnChange('content'),
      async ({ doc, previousDoc, req }) => {
        await audit({
          req,
          action: 'settings.updated',
          entity: { type: 'page-content', id: 'page-content' },
          before: previousDoc,
          after: doc,
        })
        return doc
      },
    ],
  },
}
