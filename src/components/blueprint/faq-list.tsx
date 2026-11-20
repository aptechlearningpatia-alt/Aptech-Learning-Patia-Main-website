import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type Item = { key: string; question: ReactNode; answer: ReactNode }

function Question({ item }: { item: Item }) {
  return (
    <details className="group rounded-lg border border-rule bg-paper-raised">
      <summary className="flex min-h-[4.125rem] cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-[1.375rem] py-3 text-[1.0625rem] font-semibold [&::-webkit-details-marker]:hidden">
        {item.question}
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-paper transition-transform duration-200 group-open:rotate-45"
        >
          <Plus className="size-4" strokeWidth={3} />
        </span>
      </summary>
      <p className="px-[1.375rem] pb-[1.375rem] text-[0.9375rem] leading-[1.65] text-ink-soft">
        {item.answer}
      </p>
    </details>
  )
}

/**
 * Questions as disclosures, closed by default; each answer opens under its
 * question (native `<details>`, so it works without JavaScript). From md up
 * they sit in two columns of equal length, each column a stack of its own so
 * an open answer only pushes down the questions under it; with an odd number
 * the last question spans both columns. Used by the home page's and programme
 * pages' FAQs.
 */
export function FaqList({ items, className }: { items: Item[]; className?: string }) {
  const half = Math.floor(items.length / 2)
  const columns = [items.slice(0, half), items.slice(half, half * 2)]
  const last = items.length % 2 === 1 ? items[items.length - 1] : undefined
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      <div className="grid items-start gap-2.5 md:grid-cols-2">
        {columns.map((column, i) =>
          column.length ? (
            <div key={i} className="flex flex-col gap-2.5">
              {column.map((item) => (
                <Question key={item.key} item={item} />
              ))}
            </div>
          ) : null,
        )}
      </div>
      {last && <Question item={last} />}
    </div>
  )
}
