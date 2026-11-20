import type { CollectionConfig } from 'payload'

import { isStaff, isStaffOrPublished } from '@/access'
import { hasRole } from '@/access/roles'
import { seoFields, slugField } from '@/fields'
import { invalidateOnChange } from '@/lib/cache'
import { ARTICLE_ARTS, ARTICLE_TOPIC_LABELS, ARTICLE_TOPICS } from '@/modules/content/topics'

/** Beginner guides and articles. The page shows when it was last updated. */
export const Articles: CollectionConfig = {
  slug: 'articles',
  admin: {
    group: 'Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'subject', '_status', 'updatedAt'],
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  versions: { drafts: true, maxPerDoc: 20 },
  defaultSort: '-publishedAt',
  access: { read: isStaffOrPublished, create: isStaff, update: isStaff, delete: isStaff },
  fields: [
    { name: 'title', type: 'text', required: true },
    slugField('title'),
    { name: 'excerpt', type: 'textarea', required: true, maxLength: 300 },
    {
      type: 'row',
      fields: [
        {
          name: 'topic',
          type: 'select',
          options: ARTICLE_TOPICS.map((value) => ({ value, label: ARTICLE_TOPIC_LABELS[value] })),
        },
        {
          name: 'art',
          type: 'select',
          options: ARTICLE_ARTS.map((value) => ({
            value,
            label: value.charAt(0).toUpperCase() + value.slice(1),
          })),
          admin: { description: 'Illustration on the card when there is no cover photo.' },
        },
      ],
    },
    { name: 'cover', type: 'upload', relationTo: 'media' },
    { name: 'body', type: 'richText', required: true },
    {
      type: 'row',
      fields: [
        { name: 'author', type: 'relationship', relationTo: 'instructors' },
        { name: 'subject', type: 'relationship', relationTo: 'subjects' },
      ],
    },
    { name: 'relatedCourses', type: 'relationship', relationTo: 'courses', hasMany: true },
    { name: 'publishedAt', type: 'date', admin: { position: 'sidebar' } },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description:
          'Shown first on the blog. The newest featured article wins; without one, the newest article is featured.',
      },
    },
    seoFields,
  ],
  hooks: {
    ...invalidateOnChange('content'),
    beforeChange: [
      ({ data }) => {
        if (data._status === 'published') data.publishedAt ??= new Date().toISOString()
        return data
      },
    ],
  },
}
