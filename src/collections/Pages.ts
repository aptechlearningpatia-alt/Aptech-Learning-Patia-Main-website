import type { CollectionConfig } from 'payload'

import { isStaff, isStaffOrPublished } from '@/access'
import { hasRole } from '@/access/roles'
import { seoFields, slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'

/** Top-level URLs already used by the site; a page can't take them. */
export const RESERVED_PAGE_SLUGS = [
  'about',
  'account',
  'admin',
  'analytics',
  'api',
  'articles',
  'auth',
  'book-a-demo',
  'career-evaluation',
  'career-services',
  'checkout',
  'contact',
  'courses',
  'dashboard',
  'dev',
  'enrol',
  'forgot-password',
  'instructors',
  'learning-paths',
  'login',
  'payments',
  'programme-finder',
  'programmes',
  'receipts',
  'register',
  'reset-password',
  'resources',
  'stories',
  'support',
  'teach',
  'verify-email',
]

/** Simple content pages served at /<slug>: About, policies, terms. */
export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'kind', '_status', 'updatedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  versions: { drafts: true, maxPerDoc: 20 },
  access: { read: isStaffOrPublished, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('content'),
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title', RESERVED_PAGE_SLUGS),
    {
      name: 'kind',
      type: 'select',
      required: true,
      defaultValue: 'other',
      options: [
        { label: 'About', value: 'about' },
        { label: 'Policy (privacy, terms, refunds…)', value: 'policy' },
        { label: 'Other', value: 'other' },
      ],
      admin: { position: 'sidebar', description: 'Policies are listed in the footer.' },
    },
    { name: 'summary', type: 'textarea', maxLength: 300 },
    { name: 'body', type: 'richText', required: true },
    seoFields,
  ],
}
