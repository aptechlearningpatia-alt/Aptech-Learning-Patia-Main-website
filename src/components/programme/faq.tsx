import { getTranslations } from 'next-intl/server'

import { FaqList } from '@/components/blueprint/faq-list'
import type { ProgrammeDetail } from '@/modules/catalog/programmes'

/**
 * The programme's own questions (its FAQ list, staff-editable; left out when
 * empty). The call back sits in the closing band right below (D134), so there
 * is no second "talk to an expert" card here.
 */
export async function ProgrammeFaq({ programme }: { programme: ProgrammeDetail }) {
  const t = await getTranslations('programme')
  const { faqs } = programme
  if (faqs.length === 0) return null
  return (
    <section id="faq" aria-labelledby="faq-title" className="container-page scroll-mt-24 pt-10">
      <div className="flex flex-col">
        <h2 id="faq-title" className="mb-8 text-h2 leading-[1.15]">
          {t('faq.title')}
        </h2>
        <FaqList
          items={faqs.map((faq, i) => ({
            key: String(i),
            question: faq.question,
            answer: faq.answer,
          }))}
        />
      </div>
    </section>
  )
}
