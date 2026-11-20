import type { Access, CollectionConfig, Where } from 'payload'

import { nobody } from '@/access'
import { hasRole } from '@/access/roles'

/** Staff see every message; a learner the non-internal messages on their own requests. */
const readMessages: Access = ({ req }): boolean | Where => {
  if (hasRole(req.user, 'admin', 'staff')) return true
  if (req.user)
    return {
      and: [{ 'request.requester': { equals: req.user.id } }, { internal: { equals: false } }],
    }
  return false
}

/** One message in a support thread. Internal notes are visible to staff only. Written only by the support service. */
export const SupportMessages: CollectionConfig = {
  slug: 'support-messages',
  admin: {
    group: 'Support',
    defaultColumns: ['request', 'author', 'internal', 'createdAt'],
    hidden: true,
  },
  defaultSort: 'createdAt',
  access: { read: readMessages, create: nobody, update: nobody, delete: nobody },
  fields: [
    {
      name: 'request',
      type: 'relationship',
      relationTo: 'support-requests',
      required: true,
      index: true,
    },
    { name: 'author', type: 'relationship', relationTo: 'users', required: true },
    {
      name: 'authorName',
      type: 'text',
      admin: { description: 'Shown to the learner (they can’t see staff accounts).' },
    },
    { name: 'fromStaff', type: 'checkbox', defaultValue: false },
    { name: 'internal', type: 'checkbox', defaultValue: false, index: true },
    { name: 'body', type: 'textarea', required: true, maxLength: 5000 },
  ],
}
