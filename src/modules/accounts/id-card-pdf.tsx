import {
  Circle,
  Document,
  Page,
  Path,
  renderToBuffer,
  StyleSheet,
  Svg,
  Text,
  View,
} from '@react-pdf/renderer'
import { createTranslator } from 'next-intl'
import type { ComponentProps } from 'react'

import { BRAND_MARK } from '@/components/blueprint/brand-mark'
import { HEX } from '@/components/blueprint/palette'
import { defaultLocale, type Locale } from '@/i18n/config'
import { catalogs } from '@/i18n/messages'

import type { IdCardView } from './id-card'

const s = StyleSheet.create({
  page: {
    backgroundColor: HEX.black,
    padding: 22,
    color: HEX.bandInk,
    fontFamily: 'Helvetica',
    fontSize: 9,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontFamily: 'Helvetica-Bold', fontSize: 13, marginLeft: 6 },
  title: {
    fontFamily: 'Courier',
    fontSize: 7,
    color: HEX.yellow,
    borderWidth: 0.75,
    borderColor: HEX.yellow,
    borderRadius: 9,
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  person: { marginTop: 18, flexDirection: 'row', alignItems: 'center' },
  ring: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: HEX.yellow,
    backgroundColor: HEX.bandRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringText: { fontFamily: 'Helvetica-Bold', fontSize: 18 },
  personText: { marginLeft: 12, flex: 1 },
  since: { fontSize: 8.5, color: HEX.bandInkSoft, marginTop: 3 },
  idBox: {
    marginTop: 16,
    backgroundColor: HEX.bandRaised,
    borderRadius: 10,
    borderWidth: 0.75,
    borderColor: HEX.bandRule,
    padding: 10,
  },
  label: { fontFamily: 'Courier', fontSize: 7.5, color: HEX.bandInkSoft },
  id: {
    fontFamily: 'Courier-Bold',
    fontSize: 22,
    color: HEX.yellow,
    letterSpacing: 1.5,
    marginTop: 3,
  },
  facts: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap' },
  fact: { width: '50%', marginBottom: 9, paddingRight: 8 },
  factWide: { width: '100%', marginBottom: 9, paddingRight: 8 },
  factLabel: { fontFamily: 'Courier', fontSize: 7, color: HEX.bandInkSoft },
  factValue: { fontFamily: 'Helvetica-Bold', fontSize: 9.5, lineHeight: 1.3, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 4 },
  inactive: { marginTop: 14, fontSize: 9, color: HEX.bandInkSoft, lineHeight: 1.4 },
  bottom: {
    marginTop: 'auto',
    borderTopWidth: 0.75,
    borderTopColor: HEX.bandRule,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tile: { backgroundColor: HEX.yellow, borderRadius: 8, padding: 6 },
  scanCol: { marginLeft: 12, flex: 1 },
  scan: { fontFamily: 'Helvetica-Bold', fontSize: 10.5 },
  scanNote: { fontSize: 7.5, color: HEX.bandInkSoft, lineHeight: 1.4, marginTop: 2 },
  pill: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0.75,
    borderColor: HEX.yellow,
    borderRadius: 8,
    paddingVertical: 2.5,
    paddingHorizontal: 7,
  },
  pillDot: { width: 5, height: 5, borderRadius: 2.5 },
  pillText: { fontFamily: 'Helvetica-Bold', fontSize: 7.5, marginLeft: 4 },
})

/**
 * Text in the PDF's built-in fonts: words are never hyphenated, and the thin
 * and narrow spaces Intl puts in time ranges (which WinAnsi fonts can't draw)
 * become no-break spaces.
 */
function Line({
  style,
  children,
}: {
  style?: ComponentProps<typeof View>['style']
  children: string
}) {
  return (
    <Text style={style} hyphenationCallback={(word) => [word]}>
      {children.replace(/[\u2009\u202f]/g, '\u00a0')}
    </Text>
  )
}

/** A programme colour's print mirror, when it has one. */
function toneHex(tone: string | null): string | null {
  return tone && tone in HEX ? HEX[tone as keyof typeof HEX] : null
}

/**
 * The student ID card as a one-page PDF (300 × 440 pt, the screen card's
 * content in built-in fonts; colours from the HEX mirrors). No money, no URL
 * text, no contact details.
 */
export function IdCardDocument({
  card,
  brand,
  locale = defaultLocale,
}: {
  card: IdCardView
  brand: string
  locale?: Locale
}) {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'idCard' })
  const dot = toneHex(card.programme?.tone ?? null)
  const active = card.state === 'active'
  return (
    <Document title={t('pdfTitle', { id: card.studentId })} author={brand}>
      <Page size={{ width: 300, height: 440 }} wrap={false} style={s.page}>
        <View style={s.head}>
          <View style={s.row}>
            <Svg width={18} height={18} viewBox="0 0 32 32">
              <Circle {...BRAND_MARK.start} fill={HEX.yellow} />
              <Path
                d={BRAND_MARK.route}
                fill="none"
                stroke={HEX.yellow}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <Circle {...BRAND_MARK.goal} fill="none" stroke={HEX.yellow} strokeWidth={3} />
            </Svg>
            <Line style={s.brand}>{brand}</Line>
          </View>
          <Line style={s.title}>{t('title')}</Line>
        </View>

        <View style={s.person}>
          <View style={s.ring}>
            <Line style={s.ringText}>{card.initials}</Line>
          </View>
          <View style={s.personText}>
            <Line
              style={{
                fontFamily: 'Helvetica-Bold',
                fontSize: card.name.length > 22 ? 14 : 18,
                lineHeight: 1.1,
              }}
            >
              {card.name}
            </Line>
            <Line style={s.since}>{t('learnerSince', { month: card.learnerSince })}</Line>
          </View>
        </View>

        <View style={s.idBox}>
          <Line style={s.label}>{t('idLabel')}</Line>
          <Line style={s.id}>{card.studentId}</Line>
        </View>

        {card.programme ? (
          <View style={s.facts}>
            <View style={s.fact}>
              <Line style={s.factLabel}>{t('programme')}</Line>
              <View style={[s.row, { marginTop: 2 }]}>
                {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
                <Line style={[s.factValue, { marginTop: 0 }]}>{card.programme.title}</Line>
              </View>
            </View>
            {card.level && (
              <View style={s.fact}>
                <Line style={s.factLabel}>{t('level')}</Line>
                <Line style={s.factValue}>{card.level}</Line>
              </View>
            )}
            {card.batch && (
              <View style={s.factWide}>
                <Line style={s.factLabel}>{t('batch')}</Line>
                <Line style={s.factValue}>{card.batch}</Line>
              </View>
            )}
            <View style={s.fact}>
              <Line style={s.factLabel}>{t('validTill')}</Line>
              <Line style={s.factValue}>{card.validUntil ?? ''}</Line>
            </View>
          </View>
        ) : (
          <Line style={s.inactive}>{t('inactiveNote')}</Line>
        )}

        <View style={s.bottom}>
          <View style={s.tile}>
            <Svg width={72} height={72} viewBox={`0 0 ${card.qr.size} ${card.qr.size}`}>
              <Path d={card.qr.path} fill={HEX.black} />
            </Svg>
          </View>
          <View style={s.scanCol}>
            <Line style={s.scan}>{t('scan')}</Line>
            <Line style={s.scanNote}>{t('scanNote')}</Line>
            <View style={s.pill}>
              <View
                style={[
                  s.pillDot,
                  active
                    ? { backgroundColor: HEX.yellow }
                    : { borderWidth: 0.75, borderColor: HEX.yellow },
                ]}
              />
              <Line style={s.pillText}>{t(`state.${card.state}`)}</Line>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  )
}

/** The learner's ID card as PDF bytes (one page). */
export async function renderIdCard(
  card: IdCardView,
  { brand, locale = defaultLocale }: { brand: string; locale?: Locale },
): Promise<Buffer> {
  return renderToBuffer(<IdCardDocument card={card} brand={brand} locale={locale} />)
}
