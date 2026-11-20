import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ProgrammeArt } from '@/components/blueprint/programme-art'
import { Button } from '@/components/ui/button'
import type { ProgrammeSummary } from '@/modules/catalog/programmes'

const hidden = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

/**
 * A programme as a card (the home board's "pick a skill" card): its drawing
 * on black in the programme colour, levels, title, tagline and first career
 * paths, and a link to the programme. Never a fee (D60).
 */
export async function ProgrammeTile({
  programme: p,
  headingLevel = 'h3',
}: {
  programme: ProgrammeSummary
  headingLevel?: 'h2' | 'h3'
}) {
  const [t, tl, th] = await Promise.all([
    getTranslations('home.programmes'),
    getTranslations('labels'),
    getTranslations('home'),
  ])
  const separator = th('separator')
  const Heading = headingLevel
  return (
    <article
      data-tone={p.tone}
      className="flex w-full flex-col gap-3.5 rounded-2xl border border-rule bg-paper-raised p-[1.625rem] transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1.5"
    >
      <div
        aria-hidden
        className="flex h-[5.75rem] items-center justify-center rounded-[1.125rem] bg-black"
      >
        <ProgrammeArt art={p.art} className="h-[4.375rem] w-[8.125rem] text-tone" />
      </div>
      {p.levels.length > 0 && (
        <p className="annot text-ink-soft">
          {p.levels.map((level) => tl(`level.${level}`)).join(separator)}
        </p>
      )}
      <Heading className="text-[1.4375rem] leading-[1.15] tracking-[-0.02em]">{p.title}</Heading>
      {p.tagline && <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{p.tagline}</p>}
      {p.careerPaths.length > 0 && (
        <p className="text-sm font-semibold">{p.careerPaths.slice(0, 2).join(separator)}</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button asChild className="h-11 px-[1.125rem] text-sm">
          <Link href={p.href}>{t.rich('view', { name: p.title, hidden })}</Link>
        </Button>
      </div>
    </article>
  )
}
