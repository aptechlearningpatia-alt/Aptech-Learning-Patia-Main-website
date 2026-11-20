import type { CollectionConfig } from 'payload'

import { isAdmin, nobody } from '@/access'
import { hasRole } from '@/access/roles'

/**
 * Append-only history of important actions. Entries are written only by the
 * `audit()` helper on the server; nobody can create, edit, or delete them
 * through the admin panel or the API.
 */
export const AuditLogs: CollectionConfig = {
  slug: 'audit-logs',
  labels: { singular: 'Audit log entry', plural: 'Audit log' },
  admin: {
    group: 'System',
    useAsTitle: 'action',
    defaultColumns: ['createdAt', 'action', 'entityType', 'entityId', 'actorLabel'],
    hidden: ({ user }) => !hasRole(user, 'admin'),
  },
  access: {
    read: isAdmin,
    create: nobody,
    update: nobody,
    delete: nobody,
  },
  defaultSort: '-createdAt',
  fields: [
    { name: 'action', type: 'text', required: true, index: true },
    { name: 'entityType', type: 'text', required: true, index: true },
    { name: 'entityId', type: 'text', required: true, index: true },
    {
      name: 'actor',
      type: 'relationship',
      relationTo: 'users',
      admin: { description: 'Empty for system actions (seed scripts, scheduled jobs).' },
    },
    {
      name: 'actorLabel',
      type: 'text',
      required: true,
      admin: { description: "Actor's email at the time, kept even if the user is later deleted." },
    },
    { name: 'before', type: 'json' },
    { name: 'after', type: 'json' },
  ],
}
