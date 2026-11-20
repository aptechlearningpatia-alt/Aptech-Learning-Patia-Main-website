import type { CollectionConfig } from 'payload'

import { isPublic, isStaff } from '@/access'
import { invalidateOnChange } from '@/lib/cache'

/**
 * Public images (course posters, instructor photos, banners).
 * Private learner files get their own collection with signed URLs later.
 */
export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: isPublic,
    create: isStaff,
    update: isStaff,
    delete: isStaff,
  },
  hooks: invalidateOnChange('catalog', 'content'),
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
      admin: { description: 'Describe the image for screen-reader users.' },
    },
  ],
  upload: {
    mimeTypes: ['image/*'],
  },
}
