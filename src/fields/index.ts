import type { ArrayField, Field, TextField } from 'payload'

import { SLUG_PATTERN, slugify } from '@/lib/slug'
import { DEFAULT_TIMEZONE, isISODate, isTimeOfDay, isValidTimeZone } from '@/lib/time'

/**
 * URL slug, generated from `sourceField` when left blank. Unique per collection.
 * `reserved` slugs are refused because a fixed page already uses that URL.
 */
export function slugField(sourceField = 'title', reserved: string[] = []): TextField {
  return {
    name: 'slug',
    type: 'text',
    unique: true,
    index: true,
    admin: {
      position: 'sidebar',
      description: `Used in the page URL. Leave blank to generate it from the ${sourceField}.`,
    },
    hooks: {
      beforeValidate: [
        ({ value, data }) => {
          if (typeof value === 'string' && value.trim()) return slugify(value)
          const source = data?.[sourceField]
          return typeof source === 'string' ? slugify(source) : value
        },
      ],
    },
    validate: (value: string | null | undefined) => {
      if (!value || !SLUG_PATTERN.test(value))
        return 'Use lowercase letters, numbers and dashes only.'
      if (reserved.includes(value))
        return `"${value}" is used by another page. Choose a different slug.`
      return true
    },
  }
}

/** A list of short text items, e.g. learning outcomes or prerequisites. */
export function textList(
  name: string,
  options: { label?: string; description?: string; minRows?: number; itemLabel?: string } = {},
): ArrayField {
  return {
    name,
    type: 'array',
    label: options.label,
    minRows: options.minRows,
    labels: { singular: options.itemLabel ?? 'Item', plural: options.label ?? 'Items' },
    admin: { description: options.description, initCollapsed: false },
    fields: [{ name: 'item', type: 'text', required: true, label: false }],
  }
}

/** IANA timezone, e.g. Asia/Kolkata. */
export function timezoneField(overrides: Partial<TextField> = {}): TextField {
  return {
    name: 'timezone',
    type: 'text',
    required: true,
    defaultValue: DEFAULT_TIMEZONE,
    admin: {
      description: 'IANA timezone, e.g. Asia/Kolkata or America/New_York (not "IST"/"EST").',
    },
    validate: (value: string | null | undefined) =>
      (!!value && isValidTimeZone(value)) ||
      'Enter a full timezone name, e.g. Asia/Kolkata or America/New_York.',
    ...overrides,
  } as TextField
}

/** Calendar date stored as YYYY-MM-DD text, so it never shifts with the viewer's timezone. */
export function isoDateField(name: string, overrides: Partial<TextField> = {}): TextField {
  return {
    name,
    type: 'text',
    admin: { placeholder: 'YYYY-MM-DD' },
    validate: (value: string | null | undefined, { required }: { required?: boolean }) => {
      if (!value) return required ? 'This field is required.' : true
      return isISODate(value) || 'Use the format YYYY-MM-DD, e.g. 2026-11-02.'
    },
    ...overrides,
  } as TextField
}

/** Wall-clock time stored as 24-hour HH:mm text. */
export function timeOfDayField(name: string, overrides: Partial<TextField> = {}): TextField {
  return {
    name,
    type: 'text',
    admin: { placeholder: 'HH:mm (24-hour), e.g. 19:30' },
    validate: (value: string | null | undefined, { required }: { required?: boolean }) => {
      if (!value) return required ? 'This field is required.' : true
      return isTimeOfDay(value) || 'Use 24-hour HH:mm, e.g. 19:30.'
    },
    ...overrides,
  } as TextField
}

/** Standard SEO overrides; pages fall back to the title and overview when blank. */
export const seoFields: Field = {
  name: 'seo',
  type: 'group',
  label: 'SEO',
  admin: { description: 'Optional. Leave blank to use the title and overview.' },
  fields: [
    { name: 'metaTitle', type: 'text', maxLength: 70 },
    { name: 'metaDescription', type: 'textarea', maxLength: 170 },
  ],
}
