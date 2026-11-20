import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { createTranslator } from 'next-intl'

import { HEX } from '@/components/blueprint/palette'
import { PDF_COLORS as C, pdfStyles } from '@/components/blueprint/pdf-theme'
import { type Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'

import type { ProgrammeDetail } from './programmes'

const s = StyleSheet.create({
  ...pdfStyles,
  lede: { fontSize: 11.5, color: C.inkDim, marginBottom: 16 },
  stage: { flexDirection: 'row', marginBottom: 14 },
  rail: { width: 26, alignItems: 'center', marginRight: 10 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, marginTop: 1 },
  line: { flexGrow: 1, width: 2.5, marginTop: 3, opacity: 0.6 },
  kind: { fontSize: 8, color: C.inkDim, marginBottom: 1 },
  stageTitle: { fontFamily: 'Helvetica-Bold', fontSize: 13, lineHeight: 1.2, marginBottom: 3 },
  outcome: { marginBottom: 5 },
  label: { fontFamily: 'Helvetica-Bold', fontSize: 9, marginTop: 4, marginBottom: 1 },
  dim: { color: C.inkDim },
  project: {
    marginTop: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: C.paper,
    borderRadius: 4,
  },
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
})

/**
 * The free roadmap PDF for a programme (M32), built from its published data
 * so it always matches the programme page: every stage in teaching order
 * with its kind, weeks per level, outcome, tools, topics and project, then
 * the career paths it leads towards. No fees (D60).
 */
export function RoadmapDocument({
  programme,
  brand,
  siteUrl,
  locale,
  today,
}: {
  programme: ProgrammeDetail
  brand: string
  siteUrl: string
  locale: Locale
  today: string
}) {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'roadmapPdf' })
  const tl = createTranslator({ locale, messages: catalogs[locale], namespace: 'labels' })
  const format = createFormat(locale)
  // One colour family (D131): every programme prints in the brand accent.
  const colour = HEX.yellow
  const url = `${siteUrl}${programme.href}`
  const facts = [
    [t('stages'), String(programme.phases.length)],
    ...programme.levels.map((level) => [
      tl(`level.${level}`),
      t('weeks', { weeks: programme.weeks[level] }),
    ]),
  ]

  return (
    <Document
      title={t('docTitle', { programme: programme.title })}
      author={brand}
      language={format.intl}
    >
      <Page size="A4" style={s.page}>
        {/* The band repeats on every page; its margin keeps later pages' stages clear of it. */}
        <View style={[s.band, { borderBottomColor: colour, marginBottom: 16 }]} fixed>
          <Text style={s.brand}>{brand}</Text>
          <Text style={s.bandLabel}>{t('label')}</Text>
        </View>
        <View style={[s.body, { paddingTop: 6 }]}>
          <Text style={s.title}>{t('title', { programme: programme.title })}</Text>
          <Text style={s.lede}>{programme.tagline || programme.overview}</Text>

          <View style={s.facts}>
            {facts.map(([label, value]) => (
              <View key={label} style={s.fact}>
                <Text style={s.factLabel}>{label}</Text>
                <Text style={s.factValue}>{value}</Text>
              </View>
            ))}
          </View>

          <Text style={s.h2}>{t('route')}</Text>
          {programme.phases.map((phase, i) => {
            const last = i === programme.phases.length - 1
            const weeks = programme.levels
              .filter((level) => phase.weeks[level] > 0)
              .map((level) =>
                t('levelWeeks', { level: tl(`level.${level}`), weeks: phase.weeks[level] }),
              )
            return (
              <View key={`${i}-${phase.title}`} style={s.stage} wrap={false}>
                <View style={s.rail}>
                  <View
                    style={[
                      s.dot,
                      { borderColor: colour, backgroundColor: last ? HEX.paperRaised : colour },
                    ]}
                  />
                  {!last && <View style={[s.line, { backgroundColor: colour }]} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.kind}>
                    {t('stage', { number: i + 1, kind: tl(`phaseKind.${phase.kind}`) })}
                    {weeks.length > 0 ? ` · ${format.list(weeks)}` : ''}
                  </Text>
                  <Text style={s.stageTitle}>{phase.title}</Text>
                  <Text style={s.outcome}>{phase.outcome}</Text>
                  {phase.skills.length > 0 && (
                    <Text>
                      <Text style={s.label}>{t('tools')} </Text>
                      <Text style={s.dim}>{format.list(phase.skills)}</Text>
                    </Text>
                  )}
                  {phase.topics.map((topic) => (
                    <Text key={topic.title} style={{ marginTop: 2 }}>
                      <Text style={s.label}>{topic.title}</Text>
                      {topic.detail ? <Text style={s.dim}>{` — ${topic.detail}`}</Text> : null}
                    </Text>
                  ))}
                  <View style={s.project}>
                    <Text>
                      <Text style={s.label}>{t('project')} </Text>
                      <Text>{phase.project}</Text>
                    </Text>
                    {phase.whyItMatters && <Text style={s.dim}>{phase.whyItMatters}</Text>}
                  </View>
                </View>
              </View>
            )
          })}

          {programme.careerPaths.length > 0 && (
            <View wrap={false}>
              <Text style={s.h2}>{t('careers')}</Text>
              {programme.careerPaths.map((path) => (
                <View key={path} style={s.bullet}>
                  <View style={s.mark} />
                  <Text>{path}</Text>
                </View>
              ))}
              <Text style={[s.dim, { marginTop: 4, fontSize: 9 }]}>{t('careersNote')}</Text>
            </View>
          )}

          <Text style={{ marginTop: 14, fontSize: 9, color: C.inkDim }}>
            {t('generated', { date: format.date(today), url })}
          </Text>
        </View>
        <View style={s.footerRule} fixed />
        <Text style={s.footerLeft} fixed>
          {brand}
        </Text>
        <Text style={s.footerRight} fixed>
          {url}
        </Text>
      </Page>
    </Document>
  )
}
