import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

import { TitleBlock } from '@/components/blueprint/title-block'
import { InquiryForm } from '@/components/forms/inquiry-form'
import {
  BOARD_FIELDS,
  CARD,
  heroMark,
  PageHero,
  PANEL,
  PLAIN_WRAP,
} from '@/components/site/page-hero'
import { Button } from '@/components/ui/button'
import { whatsappHref } from '@/lib/contact'
import { cn } from '@/lib/utils'
import { getBatchByCode, getCourseBySlug, getSiteSettings } from '@/modules/catalog/queries'
import { INQUIRY_TYPES, type InquiryType } from '@/modules/crm/rules'
import { contactLinks } from '@/components/site/contact-links'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')
  return {
    title: t('contact'),
    description: t('contactDescription'),
    robots: { index: true, follow: true },
  }
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * The inquiry form in the new design (Services board's request panel): the
 * form beside what the request is about, a way to a free career call and
 * WhatsApp. Linked from course and batch pages with the course, batch and
 * request type already chosen (?course=…&batch=…&type=…).
 */
export default async function ContactPage({ searchParams }: PageProps<'/contact'>) {
  const params = await searchParams
  const slug = first(params.course)
  const code = first(params.batch)
  const rawType = first(params.type)
  const type: InquiryType = INQUIRY_TYPES.includes(rawType as InquiryType)
    ? (rawType as InquiryType)
    : 'question'

  const [settings, t, tc, tn] = await Promise.all([
    getSiteSettings(),
    getTranslations('contactPage'),
    getTranslations('contact'),
    getTranslations('nav'),
  ])
  const course = slug && /^[a-z0-9-]{1,80}$/.test(slug) ? await getCourseBySlug(slug) : null
  const batch =
    course && code && /^[a-z0-9-]{1,40}$/i.test(code) ? await getBatchByCode(course, code) : null

  const title =
    type === 'waitlist'
      ? t('titleWaitlist')
      : type === 'notify'
        ? t('titleNotify')
        : type === 'callback'
          ? t('titleCallback')
          : course
            ? t('titleCourse', { course: course.title })
            : t.rich('heading', { mark: heroMark })
  const lede =
    (type === 'waitlist' || type === 'notify') && course && batch
      ? t(type === 'waitlist' ? 'ledeWaitlist' : 'ledeNotify', {
          course: course.title,
          code: batch.view.code,
        })
      : t('lede')

  const query = new URLSearchParams(
    Object.entries({ course: slug, batch: code, type: rawType }).filter(
      (e): e is [string, string] => !!e[1],
    ),
  ).toString()
  const sourcePage = `/contact${query ? `?${query}` : ''}`

  return (
    <div className={PLAIN_WRAP}>
      <PageHero id="contact-title" label={t('label')} title={title} lede={<p>{lede}</p>} />
      <section aria-label={t('formLabel')}>
        <div className="container-page grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:items-start">
          <div className={cn(PANEL, BOARD_FIELDS)}>
            <InquiryForm
              type={type}
              courseId={course?.id}
              batchCode={batch?.view.code}
              sourcePage={sourcePage}
            />
          </div>

          <aside aria-label={t('asideLabel')} className="flex flex-col gap-4">
            {course && (
              <div className="rounded-xl border border-yellow/45 bg-saffron-wash p-6 dark:border-yellow/25">
                <TitleBlock
                  label={t('about')}
                  className="text-ink [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0"
                  rows={[
                    { label: t('about'), value: course.title, wide: true },
                    ...(batch
                      ? [
                          {
                            label: t('batch', { code: batch.view.code }),
                            value: `${batch.view.days}, ${batch.view.time}`,
                            wide: true,
                          },
                        ]
                      : []),
                  ]}
                />
              </div>
            )}
            <div className="on-black flex flex-col gap-3 rounded-xl border border-transparent p-6 dark:border-rule">
              <p className="annot text-yellow">{t('callLabel')}</p>
              <p className="font-display text-[1.5rem] leading-[1.15] font-bold tracking-[-0.02em]">
                {t('callTitle')}
              </p>
              <p className="text-[0.9375rem] leading-[1.6] text-ink/80">{t('callBody')}</p>
              <Button asChild className="self-start">
                <Link href={contactLinks.advisor()}>{tn('advisor')}</Link>
              </Button>
            </div>
            {settings.whatsappNumber && (
              <div className={cn(CARD, 'flex flex-col gap-3')}>
                <p className="font-bold">{t('orWhatsApp')}</p>
                <Button asChild variant="outline" className="self-start">
                  <a
                    href={whatsappHref(
                      settings.whatsappNumber,
                      tc('askMessage', { topic: course ? course.title : tc('generalTopic') }),
                    )}
                  >
                    {t('whatsapp')}
                  </a>
                </Button>
              </div>
            )}
            {settings.supportHours && (
              <p className="annot px-1 text-ink-soft">
                {t('hours', { hours: settings.supportHours })}
              </p>
            )}
          </aside>
        </div>
      </section>
    </div>
  )
}
