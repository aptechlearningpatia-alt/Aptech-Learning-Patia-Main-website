import type { Payload } from 'payload'

import en from '../../messages/en.json' with { type: 'json' }

/** Message markup (`<mark>…</mark>`) as Page content's *stars*; other tags are dropped. */
const plain = (text: string) =>
  text.replace(/<mark>(.*?)<\/mark>/g, '*$1*').replace(/<\/?\w+>/g, '')

/**
 * Fills Page content (D141) with the site's current wording, so staff see in
 * the admin exactly what the site shows and can change it. Each list is
 * filled only while it is empty, so staff changes are never overwritten.
 */
export async function seedPageContent(payload: Payload): Promise<void> {
  const current = await payload.findGlobal({ slug: 'page-content', overrideAccess: true })
  const home = en.home
  const offers = home.offers
  const faq = home.faq
  const about = en.about

  const data = {
    home: {
      hero: {
        badge: current.home?.hero?.badge || home.hero2.badge,
        title: current.home?.hero?.title || plain(home.hero2.title),
        lede:
          current.home?.hero?.lede ||
          'Live courses, taught by working engineers. Pick one and start this week.',
      },
      services: {
        show: current.home?.services?.show ?? true,
        title: current.home?.services?.title || offers.servicesTitle,
        lede:
          current.home?.services?.lede ||
          '{count} career services to get you ready for the job market, with or without a course.',
        cards: current.home?.services?.cards?.length
          ? current.home.services.cards
          : [
              {
                ...offers.services.resume,
                action: 'book_resume' as const,
                icon: 'resume' as const,
              },
              { ...offers.services.readiness, action: 'book_mock' as const, icon: 'mock' as const },
              {
                ...offers.services.counselling,
                action: 'advisor' as const,
                icon: 'counselling' as const,
              },
            ],
      },
      how: {
        show: current.home?.how?.show ?? true,
        title: current.home?.how?.title || offers.howTitle,
        lede: current.home?.how?.lede || offers.howLede,
        steps: current.home?.how?.steps?.length
          ? current.home.how.steps
          : (['pick', 'reserve', 'call', 'start'] as const).map((key) => offers.how[key]),
        button: current.home?.how?.button || offers.howCta,
      },
      faq: {
        show: current.home?.faq?.show ?? true,
        title: current.home?.faq?.title || faq.title,
        items: current.home?.faq?.items?.length
          ? current.home.faq.items
          : [
              { question: faq.choose.q, answer: plain(faq.choose.a) },
              {
                question: faq.levels.q,
                answer: `${faq.levels.aGeneric} Lengths: {levels}.`,
              },
              { question: faq.working.q, answer: 'Yes. {batches}.' },
              { question: faq.cost.q, answer: faq.cost.a },
              { question: faq.after.q, answer: faq.after.a },
              { question: faq.job.q, answer: faq.job.a },
            ],
      },
    },
    about: {
      title: current.about?.title || plain(about.hero.title),
      beliefs: {
        show: current.about?.beliefs?.show ?? true,
        title: current.about?.beliefs?.title || about.beliefs.title,
        items: current.about?.beliefs?.items?.length
          ? current.about.beliefs.items
          : Object.values(about.beliefs.items),
      },
      week: { show: current.about?.week?.show ?? true },
      promise: {
        show: current.about?.promise?.show ?? true,
        title: current.about?.promise?.title || about.promise.title,
        items: current.about?.promise?.items?.length
          ? current.about.promise.items
          : Object.values(about.promise.items).map((text) => ({ text })),
      },
    },
  }
  await payload.updateGlobal({ slug: 'page-content', data, overrideAccess: true })
  payload.logger.info('Seed: page content filled where empty.')
}
