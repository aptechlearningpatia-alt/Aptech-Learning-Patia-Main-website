import type { CollectionConfig } from 'payload'

import { isPublic, isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'
import { ARTICLE_ARTS } from '@/modules/content/topics'

/**
 * Blog topics (D143), e.g. "Career guide" or one per programme. The blog's
 * filter lists the topics that have articles, in this order; the address
 * part is the topic's filter value (`/resources?topic=<address>`).
 */
export const ArticleTopics: CollectionConfig = {
  slug: 'article-topics',
  labels: { singular: 'Blog topic', plural: 'Blog topics' },
  admin: {
    group: 'Content',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'order'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  defaultSort: 'order',
  access: { read: isPublic, create: isStaff, update: isStaff, delete: isStaff },
  hooks: invalidateOnChange('content'),
  fields: [
    { name: 'name', type: 'text', required: true, maxLength: 40 },
    slugField('name'),
    {
      name: 'art',
      label: 'Drawing',
      type: 'select',
      options: ARTICLE_ARTS.map((value) => ({
        value,
        label: value.charAt(0).toUpperCase() + value.slice(1),
      })),
      admin: {
        description: 'Cover drawing for its articles that have no photo or drawing of their own.',
      },
    },
    {
      name: 'order',
      type: 'number',
      defaultValue: 0,
      admin: { position: 'sidebar', description: 'Lower numbers come first in the blog filter.' },
    },
  ],
}
