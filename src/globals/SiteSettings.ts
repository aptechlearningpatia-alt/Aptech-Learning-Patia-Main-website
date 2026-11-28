import type { GlobalConfig } from 'payload'

import { HOME_PROGRAMME_COUNT } from '@/modules/catalog/programmes'

import { isAdmin, isPublic } from '@/access'
import { hasRole } from '@/access/roles'
import { invalidateGlobalOnChange } from '@/lib/cache'
import { audit } from '@/modules/audit/audit'
import { DEFAULT_TIMEZONE, isValidTimeZone } from '@/lib/time'

// E.164: + then country code and number, 8–15 digits total.
const E164 = /^\+[1-9]\d{7,14}$/

/** Institute-wide details shown on the public site. Everything here is public. */
export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site settings',
  admin: {
    group: 'System',
    hidden: ({ user }) => !hasRole(user, 'admin'),
  },
  access: {
    read: isPublic,
    update: isAdmin,
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'instituteName', type: 'text', required: true, defaultValue: 'Aptech Learning' },
        { name: 'tagline', type: 'text', maxLength: 160 },
      ],
    },
    { name: 'logo', type: 'upload', relationTo: 'media' },
    {
      // D130: the courses change every few months, so staff choose the home page's three.
      name: 'homeProgrammes',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      maxRows: HOME_PROGRAMME_COUNT,
      maxDepth: 0,
      label: 'Home page courses',
      admin: {
        description:
          'Up to four published programmes, in the order the home page shows them. Leave empty to show the first four published programmes.',
      },
    },
    {
      type: 'collapsible',
      label: 'Contact',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'contactEmail', type: 'email' },
            {
              name: 'staffNotificationEmail',
              type: 'email',
              admin: {
                description:
                  'Where new inquiries and demo bookings are announced. Defaults to the contact email.',
              },
            },
            {
              name: 'contactPhone',
              type: 'text',
              validate: (value: string | null | undefined) =>
                !value || E164.test(value) || 'Use international format, e.g. +919876543210',
            },
            {
              name: 'whatsappNumber',
              type: 'text',
              admin: { description: 'Shown as the "Chat on WhatsApp" link.' },
              validate: (value: string | null | undefined) =>
                !value || E164.test(value) || 'Use international format, e.g. +919876543210',
            },
          ],
        },
        {
          name: 'whatsappCommunityUrl',
          label: 'WhatsApp community link',
          type: 'text',
          admin: {
            description: 'Invite link to the community, e.g. https://chat.whatsapp.com/…',
          },
          validate: (value: string | null | undefined) =>
            !value ||
            /^https:\/\/(chat\.whatsapp\.com|whatsapp\.com|wa\.me)\//.test(value) ||
            'Use a WhatsApp link that starts with https://chat.whatsapp.com/',
        },
        {
          name: 'supportHours',
          type: 'text',
          admin: { description: 'e.g. "Mon–Sat, 10:00–19:00 IST"' },
        },
        { name: 'address', type: 'textarea' },
      ],
    },
    {
      name: 'offlinePaymentInstructions',
      type: 'textarea',
      admin: {
        description:
          'Shown and emailed to learners who choose to pay offline: bank account, UPI ID, where to pay cash. Learners quote their enrollment reference.',
      },
    },
    {
      name: 'defaultTimezone',
      type: 'text',
      required: true,
      defaultValue: DEFAULT_TIMEZONE,
      admin: { description: 'IANA timezone, e.g. Asia/Kolkata. Used when a batch has none.' },
      validate: (value: string | null | undefined) =>
        (!!value && isValidTimeZone(value)) || 'Enter a valid IANA timezone, e.g. Asia/Kolkata',
    },
    {
      name: 'faqs',
      type: 'array',
      labels: { singular: 'FAQ', plural: 'General FAQs (home page)' },
      fields: [
        { name: 'question', type: 'text', required: true },
        { name: 'answer', type: 'textarea', required: true },
      ],
    },
    {
      name: 'introOffer',
      type: 'group',
      label: 'Introductory offer',
      admin: {
        description:
          'While on, every course seat and career-service booking costs ₹0 (shown to people only once they enrol or book). Turn off to charge the normal fees again.',
      },
      fields: [
        { name: 'active', type: 'checkbox', defaultValue: false, label: 'Offer is on' },
        {
          name: 'coursePriceRupees',
          type: 'number',
          min: 0,
          defaultValue: 49,
          label: 'Course price shown struck through (₹)',
          admin: {
            description:
              'One price shown on course pages and at enrolment in place of the level fees while the offer is on.',
          },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'mockInterviewRupees',
              type: 'number',
              min: 0,
              defaultValue: 199,
              label: 'Mock interview price (₹)',
            },
            {
              name: 'resumeBuildingRupees',
              type: 'number',
              min: 0,
              defaultValue: 299,
              label: 'Resume building price (₹)',
            },
          ],
        },
      ],
    },
    {
      name: 'socialLinks',
      type: 'array',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'label', type: 'text', required: true },
            { name: 'url', type: 'text', required: true },
          ],
        },
      ],
    },
  ],
  hooks: {
    afterChange: [
      invalidateGlobalOnChange('settings'),
      async ({ doc, previousDoc, req }) => {
        await audit({
          req,
          action: 'settings.updated',
          entity: { type: 'site-settings', id: 'site-settings' },
          before: previousDoc,
          after: doc,
        })
        return doc
      },
    ],
  },
}
