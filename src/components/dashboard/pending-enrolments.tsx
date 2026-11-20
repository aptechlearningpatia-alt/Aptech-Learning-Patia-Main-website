import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Button } from '@/components/ui/button'
import type { PendingView } from '@/modules/learning/board'
import { checkoutStatusPath } from '@/modules/payments/service'

/** Unpaid enrolments, each with "Finish enrolling" (M25's done step). */
export async function PendingEnrolments({ pending }: { pending: PendingView[] }) {
  const t = await getTranslations('dashboard')
  return (
    <section
      aria-labelledby="pending-title"
      className="flex flex-col gap-3 rounded-xl bg-saffron-wash p-5 text-ink"
    >
      <h2 id="pending-title" className="text-lg leading-tight">
        {t('pending.title')}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {pending.map((p) => (
          <li key={p.reference} className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold">
              {t('pending.item', { programme: p.title, code: p.batchCode })}
            </span>
            <Button asChild variant="outline" size="sm">
              <Link href={checkoutStatusPath(p.reference)}>{t('pending.finish')}</Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
