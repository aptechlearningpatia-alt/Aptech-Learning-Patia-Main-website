import { Document, Page, renderToBuffer, StyleSheet, Text, View } from '@react-pdf/renderer'
import { createTranslator } from 'next-intl'
import type { Payload } from 'payload'

import { PDF_COLORS as C, pdfStyles } from '@/components/blueprint/pdf-theme'
import { defaultLocale, type Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import { env } from '@/lib/env'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import type { Batch, Course, Enrollment, Payment, SiteSetting, User } from '@/payload-types'

/** Everything printed on a receipt, gathered from current data. */
export type ReceiptData = {
  brand: string
  address?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  receiptNumber: string
  paidAt: string
  status: Payment['status']
  method: Payment['method']
  gatewayId?: string | null
  offlineReference?: string | null
  learner: { name: string; email: string }
  /** The learner's student ID (D75), printed under their email. */
  studentId: string | null
  course: string
  batchCode: string
  startDate: string
  endDate: string
  reference: string
  basePaise: number
  discountPaise: number
  discountCode?: string | null
  amountPaise: number
  /** Set when the payment is one instalment of a plan (D91): which one, of how many. */
  instalment: { number: number; of: number } | null
}

/** Payments that have a receipt: money was received, even if it's being refunded. */
export const RECEIPT_STATUSES: Payment['status'][] = [
  'succeeded',
  'refund_pending',
  'refunded',
  'partially_refunded',
]

/** Receipt numbers as issued (D41): RC-YYYY-NNNNNN. */
export const RECEIPT_NUMBER = /^RC-\d{4}-\d{6}$/

/**
 * A receipt the viewer may download: one for their own enrolment (staff: any).
 * Null for everyone else, for visitors and for numbers that don't exist, so the
 * route answers all of them with the same 404.
 */
export async function receiptForViewer(
  payload: Payload,
  viewer: User | null,
  number: string,
): Promise<ReceiptData | null> {
  if (!viewer || !RECEIPT_NUMBER.test(number)) return null
  const { docs } = await payload.find({
    collection: 'payments',
    where: { receiptNumber: { equals: number } },
    depth: 0,
    limit: 1,
    user: viewer,
    overrideAccess: false,
  })
  return docs[0] ? loadReceipt(payload, docs[0].id) : null
}

/** Load a receipt's data by payment id (no access checks; callers check access first). */
export async function loadReceipt(
  payload: Payload,
  paymentId: number,
): Promise<ReceiptData | null> {
  const payment = (await payload
    .findByID({ collection: 'payments', id: paymentId, depth: 0, overrideAccess: true })
    .catch(() => null)) as Payment | null
  if (!payment?.receiptNumber || !payment.paidAt || !RECEIPT_STATUSES.includes(payment.status))
    return null
  const enrollment = (await payload.findByID({
    collection: 'enrollments',
    id: typeof payment.enrollment === 'object' ? payment.enrollment.id : payment.enrollment,
    depth: 1,
    overrideAccess: true,
  })) as Enrollment
  const settings: SiteSetting = await payload.findGlobal({
    slug: 'site-settings',
    overrideAccess: true,
  })
  const student = enrollment.student as User
  const batch = enrollment.batch as Batch
  const course = enrollment.course as Course
  const instalmentId =
    payment.instalment == null
      ? null
      : typeof payment.instalment === 'object'
        ? payment.instalment.id
        : payment.instalment
  const [part, parts] = instalmentId
    ? await Promise.all([
        payload.findByID({
          collection: 'instalments',
          id: instalmentId,
          depth: 0,
          overrideAccess: true,
        }),
        payload.count({
          collection: 'instalments',
          where: { enrollment: { equals: enrollment.id } },
          overrideAccess: true,
        }),
      ])
    : [null, null]
  return {
    brand: settings.instituteName,
    address: settings.address,
    contactEmail: settings.contactEmail,
    contactPhone: settings.contactPhone,
    receiptNumber: payment.receiptNumber,
    paidAt: payment.paidAt,
    status: payment.status,
    method: payment.method,
    gatewayId: payment.providerPaymentId,
    offlineReference: payment.reference,
    learner: { name: student.name, email: student.email },
    studentId: student.studentId ?? null,
    course: course.title,
    batchCode: batch.code,
    startDate: batch.startDate,
    endDate: batch.endDate,
    reference: enrollment.reference!,
    basePaise: enrollment.basePaise,
    discountPaise: enrollment.discountPaise,
    discountCode: enrollment.discountCode,
    amountPaise: payment.amountPaise,
    instalment: part && parts ? { number: part.number, of: parts.totalDocs } : null,
  }
}

const s = StyleSheet.create({
  ...pdfStyles,
  party: { flexDirection: 'row', marginBottom: 18 },
  partyCol: { flex: 1, paddingRight: 16 },
  muted: { color: C.inkDim },
  strong: { fontFamily: 'Helvetica-Bold' },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: C.rule,
  },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 3,
    borderTopColor: C.accent,
    marginTop: 4,
  },
  totalText: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  issuer: { marginTop: 28, fontSize: 9, color: C.inkDim },
})

/** A printable payment receipt. */
export function ReceiptDocument({ data, locale }: { data: ReceiptData; locale: Locale }) {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'receiptPdf' })
  const format = createFormat(locale)
  // Helvetica has no rupee sign, so amounts use the currency code.
  const money = new Intl.NumberFormat(format.intl, {
    style: 'currency',
    currency: 'INR',
    currencyDisplay: 'code',
  })
  const amount = (paise: number) => money.format(paise / 100)
  const facts = [
    [t('number'), data.receiptNumber],
    [t('paidOn'), format.date(todayIn(DEFAULT_TIMEZONE, new Date(data.paidAt)))],
    [t('method'), t('methods', { method: data.method })],
    [t('reference'), data.reference],
    [
      data.method === 'online' ? t('gatewayId') : t('offlineReference'),
      (data.method === 'online' ? data.gatewayId : data.offlineReference) || '—',
    ],
    [t('status'), t('statuses', { status: data.status })],
    ...(data.instalment ? [[t('instalment'), t('instalmentOf', data.instalment)]] : []),
  ]

  return (
    <Document title={t('docTitle', { number: data.receiptNumber })} author={data.brand}>
      <Page size="A4" style={s.page}>
        <View style={s.band} fixed>
          <Text style={s.brand}>{data.brand}</Text>
          <Text style={s.bandLabel}>{t('label')}</Text>
        </View>
        <View style={s.body}>
          <Text style={s.title}>{t('title', { number: data.receiptNumber })}</Text>

          <View style={s.facts}>
            {facts.map(([label, value]) => (
              <View key={label} style={s.fact}>
                <Text style={s.factLabel}>{label}</Text>
                <Text style={s.factValue}>{value}</Text>
              </View>
            ))}
          </View>

          <View style={s.party}>
            <View style={s.partyCol}>
              <Text style={s.factLabel}>{t('receivedFrom')}</Text>
              <Text style={s.strong}>{data.learner.name}</Text>
              <Text style={s.muted}>{data.learner.email}</Text>
              {data.studentId && (
                <Text style={s.muted}>{t('studentId', { id: data.studentId })}</Text>
              )}
            </View>
            <View style={s.partyCol}>
              <Text style={s.factLabel}>{t('for')}</Text>
              <Text style={s.strong}>{data.course}</Text>
              <Text style={s.muted}>
                {t('batch', {
                  code: data.batchCode,
                  dates: format.dateRange(data.startDate, data.endDate),
                })}
              </Text>
            </View>
          </View>

          <Text style={s.h2}>{t('amounts')}</Text>
          <View style={s.line}>
            <Text>{t('fee')}</Text>
            <Text>{amount(data.basePaise)}</Text>
          </View>
          {data.discountPaise > 0 && (
            <View style={s.line}>
              <Text>{t('discount', { code: data.discountCode ?? '' })}</Text>
              <Text>{`- ${amount(data.discountPaise)}`}</Text>
            </View>
          )}
          {data.instalment && (
            <View style={s.line}>
              <Text>{t('instalmentLine', data.instalment)}</Text>
              <Text>{amount(data.amountPaise)}</Text>
            </View>
          )}
          <View style={s.total}>
            <Text style={s.totalText}>{t('paid')}</Text>
            <Text style={s.totalText}>{amount(data.amountPaise)}</Text>
          </View>

          <View style={s.issuer}>
            <Text>{t('issuedBy', { brand: data.brand })}</Text>
            {data.address && <Text>{data.address}</Text>}
            {[data.contactEmail, data.contactPhone].filter(Boolean).map((c) => (
              <Text key={c}>{c}</Text>
            ))}
          </View>
        </View>
        <View style={s.footerRule} fixed />
        <Text style={s.footerLeft} fixed>
          {data.brand}
        </Text>
        <Text style={s.footerRight} fixed>
          {env.NEXT_PUBLIC_SERVER_URL}
        </Text>
      </Page>
    </Document>
  )
}

/** Render a receipt to PDF bytes. */
export function renderReceipt(data: ReceiptData, locale: Locale = defaultLocale): Promise<Buffer> {
  return renderToBuffer(<ReceiptDocument data={data} locale={locale} />)
}
