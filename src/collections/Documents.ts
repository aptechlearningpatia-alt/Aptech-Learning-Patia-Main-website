import type { CollectionConfig } from 'payload'

import { isStaff } from '@/access'
import { hasRole } from '@/access/roles'
import { LESSON_VIDEO_TYPES } from '@/modules/learning/rules'

/**
 * Private files: payment proofs, course materials and lesson videos (later also submissions).
 * Stored in object storage and never public: staff only, served through
 * Payload's access-controlled file route.
 */
export const Documents: CollectionConfig = {
  slug: 'documents',
  admin: {
    group: 'System',
    useAsTitle: 'filename',
    hidden: ({ user }) => !hasRole(user, 'admin', 'staff'),
  },
  access: { read: isStaff, create: isStaff, update: isStaff, delete: isStaff },
  upload: {
    // Payment proofs (images, PDF), course materials (slides, notes, datasets) and lesson videos (M29).
    mimeTypes: [
      ...LESSON_VIDEO_TYPES,
      'image/*',
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/zip',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
  },
  fields: [{ name: 'description', type: 'text' }],
}
