import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { ProgrammeArt } from '@/components/blueprint/programme-art'
import { SectionHead } from '@/components/blueprint/section-head'
import { Button } from '@/components/ui/button'
import type { Format } from '@/i18n/format'
import type { FinderCatalog } from '@/modules/catalog/finder'
import { BATCH_TYPES, LEVELS } from '@/modules/catalog/programmes'

const hidden = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

/**
 * "Prefer to look around first?" (board "BROWSE"): every programme the finder
 * knows, with its levels, tagline and a link to its page. The lede follows the
 * data: levels and batch types every programme offers, else a generic line.
 */
export async function FinderBrowse({
  catalog,
  format,
}: {
  catalog: FinderCatalog
  format: Format
}) {
  const [t, tl] = await Promise.all([getTranslations('finder'), getTranslations('labels')])
  const { programmes } = catalog
  const separator = t('separator')
  const levels = LEVELS.filter((level) => programmes.every((p) => p.levels.includes(level)))
  const types = BATCH_TYPES.filter((type) =>
    programmes.every((p) => p.batches.some((b) => b.type === type)),
  )
  const levelList = format.list(levels.map((level) => tl(`level.${level}`)))
  const typeList = format.list(
    types.map((type) => t(`batchTypeLower.${type}`)),
    'disjunction',
  )
  const lede =
    levels.length && types.length
      ? t('browse.lede', { levels: levelList, types: typeList })
      : levels.length
        ? t('browse.ledeLevels', { levels: levelList })
        : t('browse.ledeGeneric')

  return (
    <section aria-labelledby="finder-browse-title" className="container-page">
      <SectionHead
        id="finder-browse-title"
        step={t('browse.step')}
        label={t('browse.label')}
        title={t('browse.title')}
        aside={<p className="text-[1.0625rem] leading-[1.6]">{lede}</p>}
      />
      <ul className="grid [grid-template-columns:repeat(auto-fit,minmax(16.25rem,1fr))] gap-4">
        {programmes.map((p) => (
          <li key={p.id} className="flex">
            <article
              data-tone={p.tone}
              aria-labelledby={`finder-browse-${p.slug}`}
              className="flex w-full flex-col gap-3.5 rounded-2xl border border-rule bg-paper-raised p-6 transition-[translate,box-shadow] duration-200 hover:shadow-lift motion-safe:hover:-translate-y-1.5"
            >
              <div aria-hidden className="aspect-[16/7] overflow-hidden rounded-[1.125rem]">
                <ProgrammeArt
                  art={p.art}
                  tone={p.tone}
                  variant={p.artVariant}
                  className="size-full"
                />
              </div>
              <p className="annot text-ink-soft">
                {p.levels.map((level) => tl(`level.${level}`)).join(separator)}
              </p>
              <h3
                id={`finder-browse-${p.slug}`}
                className="text-[1.375rem] leading-[1.15] tracking-[-0.02em]"
              >
                {p.title}
              </h3>
              {p.tagline && (
                <p className="text-[0.9375rem] leading-[1.55] text-ink-soft">{p.tagline}</p>
              )}
              <Button asChild className="mt-auto h-11 self-start px-[1.125rem] text-sm">
                <Link href={p.href}>{t.rich('browse.view', { name: p.title, hidden })}</Link>
              </Button>
            </article>
          </li>
        ))}
      </ul>
      <p className="mt-[1.375rem] text-sm text-ink-soft">{t('browse.note')}</p>
    </section>
  )
}
