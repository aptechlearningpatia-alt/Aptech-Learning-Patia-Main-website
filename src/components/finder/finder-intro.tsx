import { Check, Clock, List } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'

const step = (i: number) => ({ '--i': i }) as CSSProperties

/**
 * The top of the programme finder (board "INTRO"): label, the page's only h1
 * with the yellow box, the lede and three short facts. The h1 never animates
 * (it is the largest paint); the lede and facts join the page's one stagger.
 */
export async function FinderIntro({ showFacts }: { showFacts: boolean }) {
  const t = await getTranslations('finder.intro')
  const facts = [
    { key: 'questions', icon: List, text: t('questions') },
    { key: 'time', icon: Clock, text: t('time') },
    { key: 'signUp', icon: Check, text: t('signUp') },
  ]
  return (
    <section
      aria-labelledby="finder-title"
      className="container-page flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pt-[4.5rem] pb-9"
    >
      <div className="flex min-w-0 flex-[1_1_35rem] flex-col gap-5">
        <p className="annot text-ink-soft">{t('label')}</p>
        <h1 id="finder-title" className="text-h1 leading-[1.15]">
          {t.rich('title', {
            box: (chunks) => (
              <span className="inline-block rounded-[0.75rem] bg-yellow px-[0.14em] text-black">
                {chunks}
              </span>
            ),
          })}
        </h1>
        <p className="stagger max-w-[40rem] text-lg leading-[1.6] text-ink-soft" style={step(0)}>
          {t('lede')}
        </p>
      </div>
      {showFacts && (
        <ul aria-label={t('factsLabel')} className="stagger flex flex-wrap gap-2" style={step(1)}>
          {facts.map(({ key, icon: Icon, text }) => (
            <li
              key={key}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-rule bg-paper-raised px-4 text-sm font-semibold"
            >
              <Icon aria-hidden className="size-4" />
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
