import type { Story } from '@/payload-types'

/** Up to two initials of a name, for a portrait placeholder ("Sonali Das" → "SD"). */
export function storyInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
}

/** Public display name: the learner's name only if they agreed to show it, else initials. */
export function storyName(story: Pick<Story, 'learnerName' | 'consent'>): string {
  if (story.consent?.name) return story.learnerName
  return story.learnerName
    .split(' ')
    .map((part) => `${part[0]}.`)
    .join(' ')
}
