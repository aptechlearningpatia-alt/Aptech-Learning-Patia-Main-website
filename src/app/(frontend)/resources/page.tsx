import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { Community } from '@/components/home/community'
import { RoadmapsSection } from '@/components/resources/roadmaps'
import { getSiteSettings, listProgrammes } from '@/modules/catalog/queries'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('resources')
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    alternates: { canonical: '/resources' },
  }
}

/** The boards wrap headings and text plainly (the site's default balances headings). */
const PLAIN_WRAP = 'block [&_:is(h1,h2,h3,p)]:text-wrap'

const JUMP_LINK =
  'inline-flex min-h-11 items-center rounded-full border border-rule bg-paper-raised px-[1.125rem] text-[0.9375rem] font-semibold transition-colors duration-150 hover:border-ink'

/**
 * Free roadmaps & blog ("Resources" board, M32): the intro, one roadmap PDF
 * per programme (a stored inquiry with consent comes before the download
 * link), the blog and the WhatsApp community. `?roadmap=<slug>` opens that
 * roadmap's form on the page (the no-JS path of "Get the free PDF");
 * `?link=expired` explains a download link that no longer works; `?topic=`
 * filters the blog and `?show=all` lists every article.
 */
export default async function ResourcesPage({ searchParams }: PageProps<'/resources'>) {
  const [query, programmes, settings, t] = await Promise.all([
    searchParams,
    listProgrammes(),
    getSiteSettings(),
    getTranslations('resources'),
  ])
  const roadmap = typeof query.roadmap === 'string' ? query.roadmap : undefined
  const chosen = roadmap ? programmes.find((p) => p.slug === roadmap) : undefined
  const community = settings.whatsappCommunityUrl

  return (
    <div className={PLAIN_WRAP}>
      <section aria-labelledby="resources-title" className="pt-10 pb-14">
        <div className="container-page flex flex-col gap-[1.375rem]">
          <nav aria-label={t('breadcrumb.label')}>
            <ol className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
              <li>
                <Link
                  href="/"
                  className="font-semibold text-ink underline underline-offset-[0.18em]"
                >
                  {t('breadcrumb.home')}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <span aria-current="page">{t('breadcrumb.current')}</span>
              </li>
            </ol>
          </nav>
          <div className="flex flex-col gap-[1.375rem] pt-6 motion-safe:animate-rise">
            <p className="annot text-ink-soft">{t('hero.label')}</p>
            <h1 id="resources-title" className="max-w-[65rem] text-h1 leading-[1.15]">
              {t.rich('hero.title', {
                mark: (chunks) => (
                  <span className="inline-block rounded-xl bg-yellow px-[0.14em] text-black">
                    {chunks}
                  </span>
                ),
              })}
            </h1>
            <p className="max-w-[42.5rem] text-lg leading-[1.6] text-ink-soft">{t('hero.lede')}</p>
            <nav aria-label={t('jump.label')}>
              <ul className="flex flex-wrap gap-2 pt-1.5">
                <li>
                  <a href="#roadmaps" className={JUMP_LINK}>
                    {t('jump.roadmaps')}
                  </a>
                </li>
                {community && (
                  <li>
                    <a href="#community" className={JUMP_LINK}>
                      {t('jump.community')}
                    </a>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </div>
      </section>

      <RoadmapsSection
        programmes={programmes}
        chosen={chosen}
        expired={query.link === 'expired'}
        brand={settings.instituteName}
        step={1}
      />

      {community && (
        <Community
          url={community}
          instituteName={settings.instituteName}
          copy="resources.community"
          className="pt-24"
        />
      )}
    </div>
  )
}
