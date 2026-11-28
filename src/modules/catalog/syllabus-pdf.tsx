import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { createTranslator } from 'next-intl'

import { PDF_COLORS as C, pdfStyles } from '@/components/blueprint/pdf-theme'
import { type Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import type { Course, Subject } from '@/payload-types'

import { courseHref, LEVELS, levelWeeks, offeredLevels } from './programmes'

const s = StyleSheet.create({
  ...pdfStyles,
  overview: { fontSize: 11.5, color: C.inkDim, marginBottom: 16 },
  bullet: { flexDirection: 'row', marginBottom: 3 },
  mark: {
    width: 7,
    height: 7,
    backgroundColor: C.accent,
    borderWidth: 1,
    borderColor: C.ink,
    marginTop: 4,
    marginRight: 8,
  },
  module: { flexDirection: 'row', marginBottom: 9 },
  balloon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  balloonText: { fontFamily: 'Helvetica-Bold', fontSize: 9 },
  moduleTitle: { fontFamily: 'Helvetica-Bold', fontSize: 11 },
  topics: { color: C.inkDim },
})

/** Average weeks in a month, to say a level's length in months as the brochures do. */
const WEEKS_PER_MONTH = 52 / 12

/** The printable syllabus for a course, built from its current data. */
export function SyllabusDocument({
  course,
  brand,
  siteUrl,
  locale,
  today,
}: {
  course: Course
  brand: string
  siteUrl: string
  locale: Locale
  today: string
}) {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'syllabusPdf' })
  const tl = createTranslator({ locale, messages: catalogs[locale], namespace: 'labels' })
  const format = createFormat(locale)
  const subject = typeof course.subject === 'object' ? (course.subject as Subject).name : ''
  // A programme shows the length of every level it offers (the six-month course, the
  // one-month internship); an older single-level course its one level and length.
  const levels = offeredLevels(course.phases)
  const facts = [
    ...(levels.length
      ? levels.map((level) => {
          const weeks = levelWeeks(course.phases, level)
          return [
            tl(`level.${level}`),
            t('levelLength', { months: Math.max(1, Math.round(weeks / WEEKS_PER_MONTH)), weeks }),
          ]
        })
      : [
          [t('level'), tl(`level.${course.level}`)],
          [t('length'), t('weeks', { weeks: course.durationWeeks })],
        ]),
    [t('subject'), subject],
    [t('live'), t('hours', { hours: course.teachingHours })],
    [
      t('practice'),
      course.weeklyPracticeHours ? t('practiceValue', { hours: course.weeklyPracticeHours }) : '—',
    ],
    [t('certificate'), tl(`certificate.${course.certificate.type}`)],
  ]

  return (
    <Document title={t('docTitle', { course: course.title })} author={brand} language={format.intl}>
      <Page size="A4" style={s.page}>
        <View style={s.band} fixed>
          <Text style={s.brand}>{brand}</Text>
          <Text style={s.bandLabel}>{t('label')}</Text>
        </View>
        <View style={s.body}>
          <Text style={s.title}>{course.title}</Text>
          <Text style={s.overview}>{course.overview}</Text>

          <View style={s.facts}>
            {facts.map(([label, value]) => (
              <View key={label} style={s.fact}>
                <Text style={s.factLabel}>{label}</Text>
                <Text style={s.factValue}>{value}</Text>
              </View>
            ))}
          </View>

          {(course.outcomes?.length ?? 0) > 0 && (
            <View wrap={false}>
              <Text style={s.h2}>{t('outcomes')}</Text>
              {course.outcomes!.map((o) => (
                <View key={o.id ?? o.item} style={s.bullet}>
                  <View style={s.mark} />
                  <Text>{o.item}</Text>
                </View>
              ))}
            </View>
          )}

          {(course.phases?.length ?? 0) > 0 && (
            <View>
              <Text style={s.h2}>{t('phases')}</Text>
              {course.phases!.map((phase, i) => {
                const weeks = LEVELS.flatMap((level) =>
                  phase.weeks?.[level]
                    ? [t('phaseWeeks', { level: tl(`level.${level}`), weeks: phase.weeks[level] })]
                    : [],
                )
                return (
                  <View key={phase.id ?? i} style={s.module} wrap={false}>
                    <View style={s.balloon}>
                      <Text style={s.balloonText}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.moduleTitle}>
                        {`${phase.title} · ${tl(`phaseKind.${phase.kind}`)}`}
                      </Text>
                      {weeks.length > 0 && (
                        <Text style={s.topics}>
                          {new Intl.ListFormat(format.intl).format(weeks)}
                        </Text>
                      )}
                      <Text>{phase.outcome}</Text>
                      {(phase.topics?.length ?? 0) > 0 && (
                        <Text style={s.topics}>
                          {new Intl.ListFormat(format.intl).format(
                            phase.topics!.map((x) => x.title),
                          )}
                        </Text>
                      )}
                      <Text>{t('phaseProject', { project: phase.project })}</Text>
                    </View>
                  </View>
                )
              })}
            </View>
          )}

          {(course.modules?.length ?? 0) > 0 && (
            <View>
              <Text style={s.h2}>{t('modules')}</Text>
              {course.modules!.map((module, i) => (
                <View key={module.id ?? i} style={s.module} wrap={false}>
                  <View style={s.balloon}>
                    <Text style={s.balloonText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.moduleTitle}>{module.title}</Text>
                    {(module.topics?.length ?? 0) > 0 && (
                      <Text style={s.topics}>
                        {new Intl.ListFormat(format.intl).format(module.topics!.map((x) => x.item))}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}

          {(course.projects?.length ?? 0) > 0 && (
            <View wrap={false}>
              <Text style={s.h2}>{t('projects')}</Text>
              {course.projects!.map((p) => (
                <View key={p.id ?? p.title} style={{ marginBottom: 6 }}>
                  <Text style={s.moduleTitle}>{p.title}</Text>
                  <Text style={s.topics}>{p.description}</Text>
                </View>
              ))}
            </View>
          )}

          {(course.prerequisites?.length ?? 0) > 0 && (
            <View wrap={false}>
              <Text style={s.h2}>{t('prerequisites')}</Text>
              {course.prerequisites!.map((p) => (
                <View key={p.id ?? p.item} style={s.bullet}>
                  <View style={s.mark} />
                  <Text>{p.item}</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={{ marginTop: 14, fontSize: 9, color: C.inkDim }}>
            {t('generated', { date: format.date(today), url: `${siteUrl}${courseHref(course)}` })}
          </Text>
        </View>
        {/* Page furniture: fixed + absolute on the Text itself, as React-PDF expects. */}
        <View style={s.footerRule} fixed />
        <Text style={s.footerLeft} fixed>
          {brand}
        </Text>
        <Text style={s.footerRight} fixed>
          {`${siteUrl}${courseHref(course)}`}
        </Text>
      </Page>
    </Document>
  )
}
