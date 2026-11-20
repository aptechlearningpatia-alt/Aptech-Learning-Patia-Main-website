import { render } from '@react-email/render'
import { createElement } from 'react'
import { createTranslator } from 'next-intl'
import type { Payload } from 'payload'

import { MessageEmail, type MessageEmailProps } from '@/emails/message-email'
import { defaultLocale, intlLocales, type Locale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import { env } from '@/lib/env'
import { formatIndianMobile, whatsappHref } from '@/lib/contact'
import { sameClock, todayIn, type Weekday, zonedTimeToUtc } from '@/lib/time'
import { greetingName } from '@/modules/accounts/profile-rules'
import { makeAccountToken } from '@/modules/accounts/tokens'
import { FINDER_QUESTIONS } from '@/modules/catalog/finder'
import { courseBatchesHref, levelWeeks, planHref } from '@/modules/catalog/programmes'
import { buildIcs } from '@/modules/crm/ics'
import { ROADMAP_EMAIL_LINK_DAYS, roadmapLink } from '@/modules/crm/roadmap'
import { OVERDUE_GRACE_DAYS } from '@/modules/enrollment/rules'
import { instalmentsPath } from '@/modules/payments/instalments'
import { checkoutStatusPath } from '@/modules/payments/service'
import { attemptPath } from '@/modules/evaluations/rules'
import { lessonPath } from '@/modules/learning/rules'
import { loadReceipt, renderReceipt } from '@/modules/payments/receipt'
import type {
  Announcement,
  Batch,
  CareerTest,
  CareerTestAttempt,
  ClassSession,
  ClassUnit,
  Course,
  DemoBooking,
  DemoSlot,
  Hackathon,
  HackathonEntry,
  Enrollment,
  Inquiry,
  Instalment,
  Lesson,
  LessonDoubt,
  Payment,
  PracticeSubmission,
  Refund,
  SiteSetting,
  SupportMessage,
  SupportRequest,
  User,
} from '@/payload-types'

import type { EmailKind } from './kinds'

export type OutgoingEmail = {
  to: string
  subject: string
  html: string
  text: string
  attachments?: { filename: string; content: string | Buffer; contentType: string }[]
}

type Built = {
  to: string | null
  subject: string
  props: Omit<MessageEmailProps, 'lang' | 'brand' | 'footer'>
  ics?: string
  pdf?: { filename: string; content: Buffer }
}

const idOf = (value: number | { id: number }) => (typeof value === 'object' ? value.id : value)

const adminUrl = (collection: string, id: number) =>
  `${env.NEXT_PUBLIC_SERVER_URL}/admin/collections/${collection}/${id}`

/**
 * Build an email from current data. Returns null when it should no longer be
 * sent (e.g. a reminder for a cancelled booking, or no staff address set).
 */
export async function composeEmail(
  payload: Payload,
  kind: EmailKind,
  refId: number,
  locale: Locale = defaultLocale,
  now = new Date(),
  toUserId?: number,
): Promise<OutgoingEmail | null> {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'emails' })
  const format = createFormat(locale)
  const settings: SiteSetting = await payload.findGlobal({
    slug: 'site-settings',
    overrideAccess: true,
  })
  const brand = settings.instituteName
  const staffTo = settings.staffNotificationEmail || settings.contactEmail || null
  const given = (value?: string | null) => value || t('notProvided')

  let built: Built | null = null

  if (kind.startsWith('inquiry.')) {
    const inquiry: Inquiry = await payload.findByID({
      collection: 'inquiries',
      id: refId,
      depth: 1,
      overrideAccess: true,
    })
    const course = typeof inquiry.course === 'object' ? (inquiry.course as Course | null) : null
    const batch = typeof inquiry.batch === 'object' ? (inquiry.batch as Batch | null) : null
    const topic = course
      ? batch
        ? `${course.title} (${batch.code})`
        : course.title
      : t('generalTopic')
    const type = t('type', { type: inquiry.type })
    // Answers from the home page's career-call form (absent on other forms).
    const tf = createTranslator({ locale, messages: catalogs[locale], namespace: 'forms' })
    const answers = [
      ...(inquiry.currentStatus
        ? [
            {
              label: t('factCurrentStatus'),
              value: tf(`currentStatusOptions.${inquiry.currentStatus}`),
            },
          ]
        : []),
      ...(inquiry.preferredTime
        ? [
            {
              label: t('factPreferredTime'),
              value: tf(`preferredTimeOptions.${inquiry.preferredTime}`),
            },
          ]
        : []),
      // Answers from the Career services request form (M31).
      ...(inquiry.targetRole ? [{ label: t('factTargetRole'), value: inquiry.targetRole }] : []),
      ...(inquiry.interviewRound
        ? [
            {
              label: t('factInterviewRound'),
              value: tf(`interviewRoundOptions.${inquiry.interviewRound}`),
            },
          ]
        : []),
      ...(inquiry.resumeUrl ? [{ label: t('factResumeLink'), value: inquiry.resumeUrl }] : []),
    ]

    if (inquiry.type === 'finder_plan') {
      built = finderPlanEmail({ kind, inquiry, course, batch, locale, brand, staffTo })
    } else if (kind === 'inquiry.received') {
      const body =
        inquiry.type === 'callback'
          ? inquiry.preferredTime
            ? t('inquiryReceived.careerCallBody', { phone: given(inquiry.phone) })
            : t('inquiryReceived.callbackBody', { phone: given(inquiry.phone) })
          : inquiry.type === 'class_visit'
            ? t('inquiryReceived.visitBody', { phone: given(inquiry.phone) })
            : inquiry.type === 'seat_request'
              ? t('inquiryReceived.seatBody', { topic, phone: given(inquiry.phone) })
              : inquiry.type === 'waitlist'
                ? t('inquiryReceived.waitlistBody')
                : inquiry.type === 'notify'
                  ? t('inquiryReceived.notifyBody')
                  : inquiry.type === 'mock_interview'
                    ? t('inquiryReceived.mockInterviewBody')
                    : inquiry.type === 'resume_review'
                      ? t('inquiryReceived.resumeReviewBody', {
                          link: inquiry.resumeUrl ? 'yes' : 'no',
                        })
                      : t('inquiryReceived.body', { topic })
      const careerRequest = inquiry.type === 'mock_interview' || inquiry.type === 'resume_review'
      // A roadmap request (M32): the email's link issues a fresh short-lived download link.
      if (inquiry.type === 'roadmap') {
        built = {
          to: inquiry.email ?? null,
          subject: t('inquiryReceived.roadmapSubject', { programme: topic }),
          props: {
            preview: t('inquiryReceived.roadmapPreview', { programme: topic }),
            heading: t('inquiryReceived.roadmapHeading', { name: inquiry.name }),
            paragraphs: [
              t('inquiryReceived.roadmapBody', {
                programme: topic,
                days: ROADMAP_EMAIL_LINK_DAYS,
              }),
            ],
            facts: [{ label: t('factCourse'), value: topic }],
            action: {
              label: t('inquiryReceived.roadmapAction'),
              href: `${env.NEXT_PUBLIC_SERVER_URL}${roadmapLink('email', inquiry.id)}`,
            },
          },
        }
      } else {
        built = {
          to: inquiry.email ?? null,
          subject: careerRequest
            ? t('inquiryReceived.requestSubject', { type })
            : t('inquiryReceived.subject', { topic }),
          props: {
            preview: t('inquiryReceived.preview'),
            heading: t('inquiryReceived.heading', { name: inquiry.name }),
            paragraphs: [body],
            facts: [
              { label: t('factType'), value: type },
              { label: t('factCourse'), value: topic },
              ...answers,
              ...(inquiry.message ? [{ label: t('factMessage'), value: inquiry.message }] : []),
            ],
          },
        }
      }
    } else {
      built = {
        to: staffTo,
        subject: t('inquiryStaffAlert.subject', { type, name: inquiry.name }),
        props: {
          preview: t('inquiryStaffAlert.preview', { name: inquiry.name, type, topic }),
          heading: t('inquiryStaffAlert.heading', { type, name: inquiry.name }),
          paragraphs: [],
          facts: [
            { label: t('factName'), value: inquiry.name },
            { label: t('factEmail'), value: given(inquiry.email) },
            { label: t('factPhone'), value: given(inquiry.phone) },
            { label: t('factCourse'), value: topic },
            ...answers,
            // A preferred part of the day means little without the caller's timezone.
            ...(inquiry.preferredTime && inquiry.timezone
              ? [{ label: t('factTimezone'), value: inquiry.timezone }]
              : []),
            { label: t('factMessage'), value: given(inquiry.message) },
          ],
          action: { label: t('inquiryStaffAlert.action'), href: adminUrl('inquiries', inquiry.id) },
        },
      }
    }
  }

  if (kind.startsWith('demo.')) {
    const booking: DemoBooking = await payload.findByID({
      collection: 'demo-bookings',
      id: refId,
      depth: 0,
      overrideAccess: true,
    })
    const slotId = typeof booking.slot === 'object' ? booking.slot.id : booking.slot
    const slot: DemoSlot = await payload.findByID({
      collection: 'demo-slots',
      id: slotId,
      depth: 0,
      overrideAccess: true,
    })
    const start = new Date(slot.startsAt)
    const end = new Date(start.getTime() + slot.durationMinutes * 60_000)
    const when = format.instant(start, slot.timezone)
    const viewerZone =
      booking.timezone && booking.timezone !== slot.timezone ? booking.timezone : null
    const whenFacts = [
      { label: t('factWhen'), value: when },
      ...(viewerZone && !sameClock(viewerZone, slot.timezone, start)
        ? [{ label: t('factYourTime'), value: format.instant(start, viewerZone) }]
        : []),
      { label: t('factLength'), value: format.duration(slot.durationMinutes) },
    ]

    if (kind === 'demo.reminder') {
      // Only remind live bookings for demos that are still on and still ahead.
      if (booking.status !== 'booked' || slot.status !== 'scheduled' || start <= now) return null
    }

    if (kind === 'demo.booked' || kind === 'demo.reminder') {
      const reminder = kind === 'demo.reminder'
      built = {
        to: booking.email,
        subject: reminder
          ? t('demoReminder.subject', { title: slot.title, when })
          : t('demoBooked.subject', { title: slot.title, when }),
        props: {
          preview: reminder ? t('demoReminder.preview', { when }) : t('demoBooked.preview'),
          heading: reminder
            ? t('demoReminder.heading', { name: booking.name })
            : t('demoBooked.heading', { name: booking.name }),
          paragraphs: [
            reminder ? t('demoReminder.body', { when }) : t('demoBooked.body'),
            ...(slot.meetingLink ? [] : [t('demoBooked.linkLater')]),
          ],
          facts: [{ label: t('factSlot'), value: slot.title }, ...whenFacts],
          action: slot.meetingLink
            ? { label: t('demoBooked.action'), href: slot.meetingLink }
            : undefined,
        },
        ics: reminder
          ? undefined
          : buildIcs({
              uid: `demo-booking-${booking.id}@learnhub`,
              start,
              end,
              summary: slot.title,
              description: t('calendarDescription', { brand }),
              url: slot.meetingLink ?? undefined,
              organizerName: brand,
              organizerEmail: env.EMAIL_FROM_ADDRESS,
            }),
      }
    } else {
      built = {
        to: staffTo,
        subject: t('demoStaffAlert.subject', { title: slot.title }),
        props: {
          preview: t('demoStaffAlert.preview', { name: booking.name, title: slot.title }),
          heading: t('demoStaffAlert.heading', { name: booking.name }),
          paragraphs: [],
          facts: [
            { label: t('factSlot'), value: slot.title },
            ...whenFacts,
            { label: t('factName'), value: booking.name },
            { label: t('factEmail'), value: booking.email },
            { label: t('factPhone'), value: given(booking.phone) },
            { label: t('factMessage'), value: given(booking.message) },
          ],
          action: {
            label: t('demoStaffAlert.action'),
            href: adminUrl('demo-bookings', booking.id),
          },
        },
      }
    }
  }

  if (kind.startsWith('account.')) {
    const user = await payload.findByID({
      collection: 'users',
      id: refId,
      depth: 0,
      overrideAccess: true,
    })
    if (kind === 'account.verify') {
      // Already confirmed (e.g. signed in with Google meanwhile): nothing to send.
      if (user.emailVerifiedAt || !user.verificationIssuedAt) return null
      const link = `${env.NEXT_PUBLIC_SERVER_URL}/verify-email?token=${makeAccountToken('verify', user.id, user.verificationIssuedAt)}`
      built = {
        to: user.email,
        subject: t('accountVerify.subject', { brand }),
        props: {
          preview: t('accountVerify.preview'),
          heading: t('accountVerify.heading', { name: greetingName(user) }),
          paragraphs: [t('accountVerify.body'), t('accountVerify.expiry')],
          action: { label: t('accountVerify.action'), href: link },
        },
      }
    } else {
      if (!user.resetIssuedAt) return null
      const link = `${env.NEXT_PUBLIC_SERVER_URL}/reset-password?token=${makeAccountToken('reset', user.id, user.resetIssuedAt)}`
      built = {
        to: user.email,
        subject: t('accountReset.subject', { brand }),
        props: {
          preview: t('accountReset.preview'),
          heading: t('accountReset.heading', { name: greetingName(user) }),
          paragraphs: [t('accountReset.body'), t('accountReset.ignore')],
          action: { label: t('accountReset.action'), href: link },
        },
      }
    }
  }

  if (kind === 'enrollment.confirmed' || kind === 'payment.failed' || kind === 'payment.seatLost') {
    const payment =
      kind === 'enrollment.confirmed'
        ? null
        : ((await payload.findByID({
            collection: 'payments',
            id: refId,
            depth: 0,
            overrideAccess: true,
          })) as Payment)
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: payment ? idOf(payment.enrollment) : refId,
      depth: 1,
      overrideAccess: true,
    })) as Enrollment
    const student = enrollment.student as User
    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    const statusLink = `${env.NEXT_PUBLIC_SERVER_URL}${checkoutStatusPath(enrollment.reference!)}`
    const viewerZone =
      student.timezone && student.timezone !== batch.timezone ? student.timezone : null
    const firstClass = zonedTimeToUtc(batch.startDate, batch.startTime, batch.timezone)
    const scheduleFacts = [
      { label: t('factCourse'), value: `${course.title} (${batch.code})` },
      {
        label: t('factSchedule'),
        value: `${format.days((batch.weekdays ?? []) as Parameters<typeof format.days>[0])}, ${format.zonedTime(batch.startTime, batch.timezone, batch.startDate)}`,
      },
      { label: t('factFirstClass'), value: format.instant(firstClass, batch.timezone) },
      ...(viewerZone && !sameClock(viewerZone, batch.timezone, firstClass)
        ? [{ label: t('factYourTime'), value: format.instant(firstClass, viewerZone) }]
        : []),
    ]

    if (kind === 'enrollment.confirmed') {
      if (enrollment.status !== 'confirmed' && enrollment.status !== 'completed') return null
      const { docs: paid } = await payload.find({
        collection: 'payments',
        where: { enrollment: { equals: enrollment.id }, status: { equals: 'succeeded' } },
        sort: '-paidAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const receipt = paid[0] ? await loadReceipt(payload, paid[0].id) : null
      // Paying in instalments (D91): what is still to come, with due dates.
      const { docs: owed } =
        enrollment.paymentPlan === 'instalments'
          ? await payload.find({
              collection: 'instalments',
              where: {
                enrollment: { equals: enrollment.id },
                status: { in: ['scheduled', 'overdue'] },
              },
              sort: 'number',
              depth: 0,
              pagination: false,
              overrideAccess: true,
            })
          : { docs: [] as Instalment[] }
      built = {
        to: student.email,
        subject: t('enrollmentConfirmed.subject', { course: course.title }),
        props: {
          preview: t('enrollmentConfirmed.preview', { reference: enrollment.reference! }),
          heading: t('enrollmentConfirmed.heading', { name: greetingName(student) }),
          paragraphs: [
            t('enrollmentConfirmed.body', { code: batch.code }),
            ...(owed.length
              ? [
                  t('enrollmentConfirmed.instalments', {
                    count: owed.length,
                    parts: format.list(
                      owed.map((part) =>
                        t('instalmentDue', {
                          amount: format.money(part.amountPaise),
                          date: format.date(part.dueOn),
                        }),
                      ),
                    ),
                  }),
                ]
              : []),
            ...(receipt ? [t('enrollmentConfirmed.receipt')] : []),
            t('enrollmentConfirmed.next'),
          ],
          facts: [
            { label: t('factReference'), value: enrollment.reference! },
            ...scheduleFacts,
            {
              label: t('factPaid'),
              value: format.money(receipt?.amountPaise ?? enrollment.totalPaise),
            },
            ...(receipt ? [{ label: t('factReceipt'), value: receipt.receiptNumber }] : []),
          ],
          action: {
            label: t('enrollmentConfirmed.action'),
            href: `${env.NEXT_PUBLIC_SERVER_URL}/dashboard/${enrollment.reference}`,
          },
        },
        pdf: receipt
          ? {
              filename: `${receipt.receiptNumber}.pdf`,
              content: await renderReceipt(receipt, locale),
            }
          : undefined,
      }
    } else if (kind === 'payment.failed') {
      // Only the latest attempt, and only while the learner can still retry.
      const { docs: latest } = await payload.find({
        collection: 'payments',
        where: { enrollment: { equals: enrollment.id } },
        sort: '-createdAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (
        payment!.status !== 'failed' ||
        latest[0]?.id !== payment!.id ||
        enrollment.status !== 'pending_payment'
      )
        return null
      const holdUntil = enrollment.holdExpiresAt
        ? format.clock(new Date(enrollment.holdExpiresAt), student.timezone || batch.timezone)
        : ''
      built = {
        to: student.email,
        subject: t('paymentFailed.subject', { course: course.title }),
        props: {
          preview: t('paymentFailed.preview'),
          heading: t('paymentFailed.heading', { name: greetingName(student) }),
          paragraphs: [
            t('paymentFailed.body', { amount: format.money(payment!.amountPaise) }),
            t('paymentFailed.hold', { time: holdUntil }),
          ],
          facts: [
            { label: t('factReference'), value: enrollment.reference! },
            { label: t('factCourse'), value: `${course.title} (${batch.code})` },
            { label: t('factReason'), value: given(payment!.failureReason) },
          ],
          action: { label: t('paymentFailed.action'), href: statusLink },
        },
      }
    } else {
      // Why this money can't be kept: the seat went to someone else, the
      // enrollment was closed or replaced, or the seat was already paid for.
      const why =
        enrollment.status === 'confirmed' || enrollment.status === 'completed'
          ? 'twice'
          : enrollment.closeReason === 'hold_expired'
            ? 'seat'
            : 'closed'
      built = {
        to: student.email,
        subject: t('paymentSeatLost.subject', { course: course.title }),
        props: {
          preview: t('paymentSeatLost.preview'),
          heading:
            why === 'seat'
              ? t('paymentSeatLost.heading', { name: greetingName(student) })
              : t('paymentSeatLost.refundHeading', { name: greetingName(student) }),
          paragraphs: [
            t(`paymentSeatLost.${why}Body`, { amount: format.money(payment!.amountPaise) }),
            ...(why === 'twice' ? [] : [t('paymentSeatLost.next')]),
          ],
          facts: [
            { label: t('factReference'), value: enrollment.reference! },
            { label: t('factCourse'), value: `${course.title} (${batch.code})` },
          ],
          action: {
            label: t('paymentSeatLost.action'),
            href: `${env.NEXT_PUBLIC_SERVER_URL}${courseBatchesHref(course)}`,
          },
        },
      }
    }
  }

  if (kind === 'enrollment.offlineRequested' || kind === 'enrollment.cancelled') {
    const enrollment = (await payload.findByID({
      collection: 'enrollments',
      id: refId,
      depth: 1,
      overrideAccess: true,
    })) as Enrollment
    const student = enrollment.student as User
    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    const facts = [
      { label: t('factReference'), value: enrollment.reference! },
      { label: t('factCourse'), value: `${course.title} (${batch.code})` },
    ]
    if (kind === 'enrollment.offlineRequested') {
      if (enrollment.status !== 'pending_payment' || !enrollment.holdExpiresAt) return null
      // In instalments, the first one is what is paid now (D91).
      const { docs: first } =
        enrollment.paymentPlan === 'instalments'
          ? await payload.find({
              collection: 'instalments',
              where: { enrollment: { equals: enrollment.id }, number: { equals: 1 } },
              limit: 1,
              depth: 0,
              overrideAccess: true,
            })
          : { docs: [] as Instalment[] }
      const due = format.money(first[0]?.amountPaise ?? enrollment.totalPaise)
      const until = format.instant(
        new Date(enrollment.holdExpiresAt),
        student.timezone || batch.timezone,
      )
      built = {
        to: student.email,
        subject: t('offlineRequested.subject', {
          course: course.title,
          reference: enrollment.reference!,
        }),
        props: {
          preview: t('offlineRequested.preview', { until }),
          heading: t('offlineRequested.heading', { name: greetingName(student) }),
          paragraphs: [
            t('offlineRequested.body', { amount: due, until }),
            settings.offlinePaymentInstructions || t('offlineRequested.noInstructions'),
            t('offlineRequested.reference', { reference: enrollment.reference! }),
          ],
          facts: [...facts, { label: t('factAmount'), value: due }],
          action: {
            label: t('offlineRequested.action'),
            href: `${env.NEXT_PUBLIC_SERVER_URL}${checkoutStatusPath(enrollment.reference!)}`,
          },
        },
      }
    } else {
      if (enrollment.status !== 'cancelled' && enrollment.status !== 'withdrawn') return null
      built = {
        to: student.email,
        subject: t('enrollmentCancelled.subject', { course: course.title }),
        props: {
          preview: t('enrollmentCancelled.preview'),
          heading: t('enrollmentCancelled.heading', { name: greetingName(student) }),
          paragraphs: [
            t('enrollmentCancelled.body', { code: batch.code }),
            t('enrollmentCancelled.contact'),
          ],
          facts,
        },
      }
    }
  }

  if (kind === 'refund.processed' || kind === 'refund.rejected') {
    const refund = (await payload.findByID({
      collection: 'refunds',
      id: refId,
      depth: 2,
      overrideAccess: true,
    })) as Refund
    const enrollment = refund.enrollment as Enrollment
    const student = enrollment.student as User
    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    const amount = format.money(refund.amountPaise)
    const facts = [
      { label: t('factReference'), value: enrollment.reference! },
      { label: t('factCourse'), value: `${course.title} (${batch.code})` },
      { label: t('factAmount'), value: amount },
    ]
    if (kind === 'refund.processed') {
      if (refund.status !== 'processed') return null
      built = {
        to: student.email,
        subject: t('refundProcessed.subject', { amount }),
        props: {
          preview: t('refundProcessed.preview', { course: course.title }),
          heading: t('refundProcessed.heading', { name: greetingName(student) }),
          paragraphs: [
            refund.method === 'offline'
              ? t('refundProcessed.offline', { amount, reference: refund.reference ?? '' })
              : t('refundProcessed.gateway', { amount }),
            ...(enrollment.status === 'withdrawn' ? [t('refundProcessed.withdrawn')] : []),
          ],
          facts,
        },
      }
    } else {
      if (refund.status !== 'rejected') return null
      built = {
        to: student.email,
        subject: t('refundRejected.subject', { course: course.title }),
        props: {
          preview: t('refundRejected.preview'),
          heading: t('refundRejected.heading', { name: greetingName(student) }),
          paragraphs: [
            t('refundRejected.body'),
            refund.decisionNote ?? '',
            enrollment.status === 'confirmed'
              ? t('refundRejected.seat', { code: batch.code })
              : t('refundRejected.reply'),
          ].filter(Boolean),
          facts,
          action: {
            label: t('refundRejected.action'),
            href: `${env.NEXT_PUBLIC_SERVER_URL}${checkoutStatusPath(enrollment.reference!)}`,
          },
        },
      }
    }
  }

  if (
    kind === 'announcement.posted' ||
    kind === 'session.changed' ||
    kind === 'class.reminder24h' ||
    kind === 'class.reminder1h'
  ) {
    if (!toUserId) return null
    const announcement =
      kind === 'announcement.posted'
        ? ((await payload.findByID({
            collection: 'announcements',
            id: refId,
            depth: 0,
            overrideAccess: true,
          })) as Announcement)
        : null
    const session = announcement
      ? null
      : ((await payload.findByID({
          collection: 'class-sessions',
          id: refId,
          depth: 0,
          overrideAccess: true,
        })) as ClassSession)
    const batchId = idOf((announcement ?? session)!.batch)
    // Only learners still enrolled in the batch hear about it.
    const { docs: enrolled } = await payload.find({
      collection: 'enrollments',
      where: {
        student: { equals: toUserId },
        batch: { equals: batchId },
        status: { equals: 'confirmed' },
      },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    })
    const enrollment = enrolled[0]
    if (!enrollment) return null
    const student = (await payload.findByID({
      collection: 'users',
      id: toUserId,
      depth: 0,
      overrideAccess: true,
    })) as User
    const batch = enrollment.batch as Batch
    const course = enrollment.course as Course
    const space = `${env.NEXT_PUBLIC_SERVER_URL}/dashboard/${enrollment.reference}`
    const open = { label: t('classes.action'), href: space }

    if (announcement) {
      if (announcement.status !== 'published') return null
      built = {
        to: student.email,
        subject: t('announcement.subject', { course: course.title, title: announcement.title }),
        props: {
          preview: announcement.body.slice(0, 120),
          heading: announcement.title,
          paragraphs: announcement.body.split(/\n{2,}/),
          facts: [{ label: t('factCourse'), value: `${course.title} (${batch.code})` }],
          action: open,
        },
      }
    } else {
      const start = new Date(session!.startsAt)
      if (start <= now && kind !== 'session.changed') return null
      if (new Date(session!.endsAt) <= now) return null
      const when = format.instant(start, batch.timezone)
      const viewerZone =
        student.timezone && student.timezone !== batch.timezone ? student.timezone : null
      const yours =
        viewerZone && !sameClock(viewerZone, batch.timezone, start)
          ? [{ label: t('factYourTime'), value: format.instant(start, viewerZone) }]
          : []
      const classFact = {
        label: t('classes.factClass'),
        value: session!.topic ? `${session!.title}: ${session!.topic}` : session!.title,
      }
      const reason = session!.changeReason
        ? [t('classes.reason', { reason: session!.changeReason })]
        : []

      if (kind === 'session.changed') {
        const cancelled = session!.status === 'cancelled'
        built = {
          to: student.email,
          subject: cancelled
            ? t('classes.cancelledSubject', { course: course.title, when })
            : t('classes.movedSubject', { course: course.title, when }),
          props: {
            preview: cancelled
              ? t('classes.cancelledPreview')
              : t('classes.movedPreview', { when }),
            heading: cancelled ? t('classes.cancelledHeading') : t('classes.movedHeading'),
            paragraphs: [
              cancelled
                ? t('classes.cancelledBody', { when })
                : t('classes.movedBody', {
                    before: session!.previousStartsAt
                      ? format.instant(new Date(session!.previousStartsAt), batch.timezone)
                      : '',
                    when,
                  }),
              ...reason,
            ],
            facts: [
              { label: t('factCourse'), value: `${course.title} (${batch.code})` },
              classFact,
              ...(cancelled ? [] : [{ label: t('factWhen'), value: when }, ...yours]),
            ],
            action: open,
          },
        }
      } else {
        if (session!.status === 'cancelled' || student.notifications?.classReminders === false)
          return null
        const soon = kind === 'class.reminder1h'
        // A "day before" reminder for a class later today (e.g. moved or booked late) says today.
        const day =
          todayIn(batch.timezone, now) === todayIn(batch.timezone, start) ? 'today' : 'tomorrow'
        built = {
          to: student.email,
          subject: soon
            ? t('classes.soonSubject', { course: course.title })
            : t(`classes.${day}Subject`, {
                course: course.title,
                time: format.clock(start, batch.timezone),
              }),
          props: {
            preview: t('classes.reminderPreview', { when }),
            heading: soon ? t('classes.soonHeading') : t(`classes.${day}Heading`),
            paragraphs: [t('classes.reminderBody')],
            facts: [
              { label: t('factCourse'), value: `${course.title} (${batch.code})` },
              classFact,
              { label: t('factWhen'), value: when },
              ...yours,
            ],
            action: open,
          },
        }
      }
    }
  }

  if (kind.startsWith('support.')) {
    const message =
      kind === 'support.reply'
        ? ((await payload.findByID({
            collection: 'support-messages',
            id: refId,
            depth: 0,
            overrideAccess: true,
          })) as SupportMessage)
        : null
    if (message?.internal) return null
    const request = (await payload.findByID({
      collection: 'support-requests',
      id: message ? idOf(message.request) : refId,
      depth: 1,
      overrideAccess: true,
    })) as SupportRequest
    const requester = request.requester as User
    const link = `${env.NEXT_PUBLIC_SERVER_URL}/support/${request.reference}`
    const category = t('support.category', { category: request.category })
    const facts = [
      { label: t('factReference'), value: request.reference! },
      { label: t('support.factSubject'), value: request.subject },
      { label: t('support.factCategory'), value: category },
    ]
    if (kind === 'support.received') {
      built = {
        to: requester.email,
        subject: t('support.receivedSubject', {
          reference: request.reference!,
          subject: request.subject,
        }),
        props: {
          preview: t('support.receivedPreview'),
          heading: t('support.receivedHeading', { name: greetingName(requester) }),
          paragraphs: [
            t('support.receivedBody'),
            ...(settings.supportHours
              ? [t('support.hours', { hours: settings.supportHours })]
              : []),
          ],
          facts,
          action: { label: t('support.view'), href: link },
        },
      }
    } else if (kind === 'support.staffAlert') {
      const { docs: latest } = await payload.find({
        collection: 'support-messages',
        where: { request: { equals: request.id }, fromStaff: { equals: false } },
        sort: '-createdAt',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      built = {
        to: staffTo,
        subject: t('support.staffSubject', {
          reference: request.reference!,
          subject: request.subject,
        }),
        props: {
          preview: t('support.staffPreview', { name: requester.name }),
          heading: t('support.staffHeading', { name: requester.name }),
          paragraphs: latest[0] ? latest[0].body.split(/\n{2,}/) : [],
          facts: [
            { label: t('factName'), value: requester.name },
            { label: t('factEmail'), value: requester.email },
            ...facts,
          ],
          action: {
            label: t('support.staffAction'),
            href: adminUrl('support-requests', request.id),
          },
        },
      }
    } else {
      const author = (await payload.findByID({
        collection: 'users',
        id: idOf(message!.author),
        depth: 0,
        overrideAccess: true,
      })) as User
      built = {
        to: requester.email,
        subject: t('support.replySubject', {
          reference: request.reference!,
          subject: request.subject,
        }),
        props: {
          preview: message!.body.slice(0, 120),
          heading: t('support.replyHeading', { name: author.name }),
          paragraphs: [
            ...message!.body.split(/\n{2,}/),
            ...(request.status === 'resolved' ? [t('support.resolvedNote')] : []),
          ],
          facts,
          action: { label: t('support.reply'), href: link },
        },
      }
    }
  }

  if (kind === 'practice.reviewed') {
    const submission = (await payload.findByID({
      collection: 'practice-submissions',
      id: refId,
      depth: 1,
      overrideAccess: true,
    })) as PracticeSubmission
    const unit = submission.unit as ClassUnit
    const learner = submission.learner as User
    // The learner switched off mentor-feedback emails on their profile (M28).
    if (learner.notifications?.mentorFeedback === false) return null
    const batch = submission.batch as Batch
    const { docs: enrollments } = await payload.find({
      collection: 'enrollments',
      where: { batch: { equals: batch.id }, student: { equals: learner.id } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    const reference = enrollments[0]?.reference
    if (!reference || !submission.reviewedAt) return null
    const accepted = submission.status === 'accepted'
    built = {
      to: learner.email,
      subject: t('practice.subject', { number: unit.classNumber, title: unit.title }),
      props: {
        preview: accepted ? t('practice.acceptedPreview') : t('practice.changesPreview'),
        heading: accepted
          ? t('practice.acceptedHeading', { name: greetingName(learner) })
          : t('practice.changesHeading', { name: greetingName(learner) }),
        paragraphs: submission.feedback ? submission.feedback.split(/\n{2,}/) : [],
        facts: [
          {
            label: t('practice.factUnit'),
            value: t('practice.unit', { number: unit.classNumber, title: unit.title }),
          },
          {
            label: t('factCourse'),
            value: `${(submission.course as Course).title} (${batch.code})`,
          },
        ],
        action: {
          label: t('practice.view'),
          href: `${env.NEXT_PUBLIC_SERVER_URL}/dashboard/${reference}/practice/${unit.id}`,
        },
      },
    }
  }

  if (kind === 'doubt.answered') {
    const doubt = (await payload.findByID({
      collection: 'lesson-doubts',
      id: refId,
      depth: 1,
      overrideAccess: true,
    })) as LessonDoubt
    const learner = doubt.learner as User
    const lesson = doubt.lesson as Lesson
    // The learner switched off mentor-feedback emails on their profile (M28).
    if (learner.notifications?.mentorFeedback === false) return null
    if (doubt.status !== 'answered' || !doubt.answer) return null
    const mentor = doubt.answeredByName || t('doubt.mentor')
    built = {
      to: learner.email,
      subject: t('doubt.subject', { name: mentor, lesson: lesson.title }),
      props: {
        preview: doubt.answer.slice(0, 120),
        heading: t('doubt.heading', { name: greetingName(learner), mentor }),
        paragraphs: [
          ...doubt.answer.split(/\n{2,}/),
          ...(doubt.public ? [t('doubt.shared', { mentor })] : []),
        ],
        facts: [
          { label: t('doubt.factQuestion'), value: doubt.question },
          { label: t('doubt.factLesson'), value: lesson.title },
          {
            label: t('factCourse'),
            value: `${(doubt.course as Course).title} (${(doubt.batch as Batch).code})`,
          },
        ],
        action: {
          label: t('doubt.view'),
          href: `${env.NEXT_PUBLIC_SERVER_URL}${lessonPath(lesson.id)}#lesson-doubts`,
        },
      },
    }
  }

  if (kind.startsWith('hackathon.')) {
    const entry =
      kind === 'hackathon.corrected'
        ? null
        : ((await payload.findByID({
            collection: 'hackathon-entries',
            id: refId,
            depth: 1,
            overrideAccess: true,
          })) as HackathonEntry)
    const event = (await payload.findByID({
      collection: 'hackathons',
      id: entry ? idOf(entry.hackathon as Hackathon) : refId,
      depth: 0,
      overrideAccess: true,
    })) as Hackathon
    const learner = entry
      ? (entry.learner as User)
      : toUserId
        ? ((await payload.findByID({
            collection: 'users',
            id: toUserId,
            depth: 0,
            overrideAccess: true,
          })) as User)
        : null
    if (!learner) return null
    const link = {
      label: t('hackathon.view'),
      href: `${env.NEXT_PUBLIC_SERVER_URL}/hackathons/${event.slug}`,
    }
    const placed = entry?.rank
      ? [
          t('hackathon.placed', { rank: entry.rank }),
          entry.award ? ` ${t('hackathon.award', { award: entry.award })}` : '',
        ].join('')
      : null
    if (kind === 'hackathon.corrected') {
      built = {
        to: learner.email,
        subject: t('hackathon.correctedSubject', { title: event.title }),
        props: {
          preview: t('hackathon.correctedPreview'),
          heading: t('hackathon.correctedHeading', { name: greetingName(learner) }),
          paragraphs: [
            t('hackathon.correctedBody', { title: event.title }),
            ...(event.questionsNote ? event.questionsNote.split(/\n{2,}/) : []),
          ],
          action: link,
        },
      }
    } else if (kind === 'hackathon.results') {
      if (!event.resultsPublishedAt) return null
      built = {
        to: learner.email,
        subject: t('hackathon.resultsSubject', { title: event.title }),
        props: {
          preview: t('hackathon.resultsPreview'),
          heading: t('hackathon.resultsHeading', { name: greetingName(learner) }),
          paragraphs: [
            placed ?? t('hackathon.thanks', { title: event.title }),
            ...(entry?.feedback
              ? [t('hackathon.feedbackIntro'), ...entry.feedback.split(/\n{2,}/)]
              : []),
          ],
          action: link,
        },
      }
    } else {
      built = {
        to: learner.email,
        subject: t('hackathon.correctionSubject', { title: event.title }),
        props: {
          preview: t('hackathon.correctionPreview'),
          heading: t('hackathon.correctionHeading', { name: greetingName(learner) }),
          paragraphs: [
            ...(entry?.resultCorrectionNote ? entry.resultCorrectionNote.split(/\n{2,}/) : []),
            placed ?? t('hackathon.noPlace'),
          ],
          action: link,
        },
      }
    }
  }

  if (kind.startsWith('evaluation.')) {
    const attempt = (await payload.findByID({
      collection: 'career-test-attempts',
      id: refId,
      depth: 2,
      overrideAccess: true,
    })) as CareerTestAttempt
    const test = attempt.test as CareerTest
    const learner = typeof attempt.user === 'object' ? attempt.user : null
    if (!learner) return null
    const action = {
      label: t('evaluation.view'),
      href: `${env.NEXT_PUBLIC_SERVER_URL}${attemptPath(test.slug, attempt.reference)}`,
    }
    if (kind === 'evaluation.result') {
      if (attempt.status !== 'scored') return null
      built = {
        to: learner.email,
        subject: t('evaluation.resultSubject', { title: test.title }),
        props: {
          preview: t('evaluation.resultPreview'),
          heading: t('evaluation.resultHeading', { name: greetingName(learner) }),
          paragraphs: [
            t('evaluation.resultBody', {
              title: test.title,
              score: attempt.totalScore ?? 0,
              max: attempt.maxScore,
            }),
            ...(attempt.readiness
              ? [t(`evaluation.readiness.${attempt.readiness}`, { role: test.role })]
              : []),
            ...(attempt.readinessNote ? attempt.readinessNote.split(/\n{2,}/) : []),
            t('evaluation.noPromise'),
          ],
          action,
        },
      }
    } else {
      const opening = typeof test.opportunity === 'object' ? test.opportunity : null
      if (!attempt.shortlisted || !opening) return null
      built = {
        to: learner.email,
        subject: t('evaluation.shortlistedSubject', { title: opening.title }),
        props: {
          preview: t('evaluation.shortlistedPreview'),
          heading: t('evaluation.shortlistedHeading', { name: greetingName(learner) }),
          paragraphs: [
            t('evaluation.shortlistedBody', {
              title: opening.title,
              organisation: opening.organisation,
              test: test.title,
            }),
            t('evaluation.shortlistedNext'),
          ],
          action,
        },
      }
    }
  }

  if (kind.startsWith('instalment.')) {
    built = await instalmentEmail(payload, kind, refId, { staffTo, locale })
  }

  if (kind === 'enrollment.feeSet') {
    built = await feeSetEmail(payload, refId, locale)
  }

  if (kind === 'refund.staffAlert') {
    const refund = (await payload.findByID({
      collection: 'refunds',
      id: refId,
      depth: 2,
      overrideAccess: true,
    })) as Refund
    const enrollment = refund.enrollment as Enrollment
    const student = enrollment.student as User
    const course = enrollment.course as Course
    const amount = format.money(refund.amountPaise)
    built = {
      to: staffTo,
      subject: t('refundStaffAlert.subject', { name: student.name, amount }),
      props: {
        preview: t('refundStaffAlert.preview', { name: student.name, amount }),
        heading: t('refundStaffAlert.heading', { amount }),
        paragraphs: [refund.reason],
        facts: [
          { label: t('factName'), value: student.name },
          { label: t('factEmail'), value: student.email },
          { label: t('factCourse'), value: course.title },
          { label: t('factReference'), value: enrollment.reference! },
        ],
        action: { label: t('refundStaffAlert.action'), href: adminUrl('refunds', refund.id) },
      },
    }
  }

  if (!built?.to) return null

  const element = createElement(MessageEmail, {
    ...built.props,
    lang: intlLocales[locale],
    brand,
    footer: t('footer', { brand }),
  })
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })])
  return {
    to: built.to,
    subject: built.subject,
    html,
    text,
    attachments: built.ics
      ? [
          {
            filename: 'demo.ics',
            content: built.ics,
            contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
          },
        ]
      : built.pdf
        ? [{ ...built.pdf, contentType: 'application/pdf' }]
        : undefined,
  }
}

/**
 * Instalment emails (M26, D91): the receipt for a later instalment, reminders
 * three days before and on its due date, the overdue notice to the learner and
 * the staff alert, and a moved due date. Each is skipped when it no longer
 * applies (e.g. the instalment was paid before the reminder went out).
 */
async function instalmentEmail(
  payload: Payload,
  kind: EmailKind,
  refId: number,
  { staffTo, locale }: { staffTo: string | null; locale: Locale },
): Promise<Built | null> {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'emails' })
  const format = createFormat(locale)
  const payment =
    kind === 'instalment.paid'
      ? ((await payload
          .findByID({ collection: 'payments', id: refId, depth: 0, overrideAccess: true })
          .catch(() => null)) as Payment | null)
      : null
  const instalmentId = payment
    ? payment.instalment == null
      ? null
      : idOf(payment.instalment)
    : refId
  if (!instalmentId) return null
  const instalment = (await payload
    .findByID({ collection: 'instalments', id: instalmentId, depth: 0, overrideAccess: true })
    .catch(() => null)) as Instalment | null
  if (!instalment) return null
  const enrollment = (await payload.findByID({
    collection: 'enrollments',
    id: idOf(instalment.enrollment),
    depth: 1,
    overrideAccess: true,
  })) as Enrollment
  const student = enrollment.student as User
  const batch = enrollment.batch as Batch
  const course = enrollment.course as Course
  const { docs: schedule } = await payload.find({
    collection: 'instalments',
    where: { enrollment: { equals: enrollment.id } },
    sort: 'number',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const part = {
    number: instalment.number,
    of: schedule.length,
    amount: format.money(instalment.amountPaise),
    date: format.date(instalment.dueOn),
    course: course.title,
  }
  const name = greetingName(student)
  const collecting = enrollment.status === 'confirmed' || enrollment.status === 'completed'
  const facts = [
    { label: t('factReference'), value: enrollment.reference! },
    { label: t('factCourse'), value: `${course.title} (${batch.code})` },
  ]
  const payLink = `${env.NEXT_PUBLIC_SERVER_URL}${instalmentsPath(enrollment.reference!)}`
  // A fee set after a consultation is paid at the office (D115): no online Pay.
  const office = !!enrollment.feeStatus
  const owed = instalment.status === 'scheduled' || instalment.status === 'overdue'

  if (kind === 'instalment.paid') {
    const receipt = payment ? await loadReceipt(payload, payment.id) : null
    if (!receipt) return null
    const next = schedule.find((p) => p.status === 'scheduled' || p.status === 'overdue')
    return {
      to: student.email,
      subject: t('instalment.paid.subject', part),
      props: {
        preview: t('instalment.paid.preview', {
          ...part,
          amount: format.money(receipt.amountPaise),
        }),
        heading: t('instalment.paid.heading', { name }),
        paragraphs: [
          t('instalment.paid.body', { ...part, amount: format.money(receipt.amountPaise) }),
          next
            ? t('instalment.paid.next', {
                number: next.number,
                amount: format.money(next.amountPaise),
                date: format.date(next.dueOn),
              })
            : t('instalment.paid.done'),
          t('instalment.paid.receipt'),
        ],
        facts: [
          ...facts,
          { label: t('factPaid'), value: format.money(receipt.amountPaise) },
          { label: t('factReceipt'), value: receipt.receiptNumber },
        ],
        action: { label: t('instalment.action'), href: payLink },
      },
      pdf: {
        filename: `${receipt.receiptNumber}.pdf`,
        content: await renderReceipt(receipt, locale),
      },
    }
  }

  if (kind === 'instalment.reminder' || kind === 'instalment.due') {
    if (instalment.status !== 'scheduled' || !collecting) return null
    const key = kind === 'instalment.due' ? 'due' : 'reminder'
    return {
      to: student.email,
      subject: t(`instalment.${key}.subject`, part),
      props: {
        preview: t(`instalment.${key}.preview`, part),
        heading: t(`instalment.${key}.heading`, { name }),
        paragraphs: [
          t(`instalment.${key}.${office ? 'bodyOffice' : 'body'}`, part),
          t('instalment.grace', { days: OVERDUE_GRACE_DAYS }),
        ],
        facts: [
          ...facts,
          { label: t('factAmount'), value: part.amount },
          { label: t('instalment.factDue'), value: part.date },
        ],
        action: {
          label: office ? t('instalment.action') : t('instalment.pay', { number: part.number }),
          href: payLink,
        },
      },
    }
  }

  if (kind === 'instalment.overdue') {
    if (instalment.status !== 'overdue' || !collecting) return null
    return {
      to: student.email,
      subject: t('instalment.overdue.subject', part),
      props: {
        preview: t('instalment.overdue.preview', part),
        heading: t('instalment.overdue.heading', { name }),
        paragraphs: [
          t('instalment.overdue.body', part),
          t('instalment.overdue.paused'),
          office ? t('instalment.officeHelp') : t('instalment.overdue.help'),
        ],
        facts: [
          ...facts,
          { label: t('factAmount'), value: part.amount },
          { label: t('instalment.factDue'), value: part.date },
        ],
        action: {
          label: office ? t('instalment.action') : t('instalment.pay', { number: part.number }),
          href: payLink,
        },
      },
    }
  }

  if (kind === 'instalment.staffAlert') {
    if (instalment.status !== 'overdue' || !collecting) return null
    return {
      to: staffTo,
      subject: t('instalment.staffAlert.subject', { ...part, name: student.name }),
      props: {
        preview: t('instalment.staffAlert.preview', { ...part, name: student.name }),
        heading: t('instalment.staffAlert.heading', part),
        paragraphs: [t('instalment.staffAlert.body', part)],
        facts: [
          { label: t('factName'), value: student.name },
          { label: t('factEmail'), value: student.email },
          { label: t('factPhone'), value: student.phone || t('notProvided') },
          ...facts,
          { label: t('factAmount'), value: part.amount },
          { label: t('instalment.factDue'), value: part.date },
        ],
        action: {
          label: t('instalment.staffAlert.action'),
          href: adminUrl('enrollments', enrollment.id),
        },
      },
    }
  }

  // instalment.dueDateMoved
  if (!owed || !collecting) return null
  return {
    to: student.email,
    subject: t('instalment.moved.subject', part),
    props: {
      preview: t('instalment.moved.preview', part),
      heading: t('instalment.moved.heading', { name }),
      paragraphs: [t('instalment.moved.body', part)],
      facts: [
        ...facts,
        { label: t('factAmount'), value: part.amount },
        { label: t('instalment.factDue'), value: part.date },
      ],
      action: { label: t('instalment.action'), href: payLink },
    },
  }
}

/**
 * "Your course fee is ready" (D115): staff set the fee after the learner's
 * consultation; the learner chooses full or instalments on their dashboard
 * and pays at the office. Skipped once a plan is chosen.
 */
async function feeSetEmail(payload: Payload, refId: number, locale: Locale): Promise<Built | null> {
  const t = createTranslator({ locale, messages: catalogs[locale], namespace: 'emails' })
  const format = createFormat(locale)
  const enrollment = (await payload
    .findByID({ collection: 'enrollments', id: refId, depth: 1, overrideAccess: true })
    .catch(() => null)) as Enrollment | null
  if (!enrollment || enrollment.feeStatus !== 'awaiting_plan' || !enrollment.agreedFeePaise)
    return null
  const student = enrollment.student as User
  const batch = enrollment.batch as Batch
  const course = enrollment.course as Course
  const fee = format.money(enrollment.agreedFeePaise)
  return {
    to: student.email,
    subject: t('feeSet.subject', { course: course.title }),
    props: {
      preview: t('feeSet.preview', { fee }),
      heading: t('feeSet.heading', { name: greetingName(student) }),
      paragraphs: [t('feeSet.body', { fee, course: course.title }), t('feeSet.office')],
      facts: [
        { label: t('factReference'), value: enrollment.reference! },
        { label: t('factCourse'), value: `${course.title} (${batch.code})` },
        { label: t('factAmount'), value: fee },
      ],
      action: {
        label: t('feeSet.action'),
        href: `${env.NEXT_PUBLIC_SERVER_URL}/dashboard/${enrollment.reference}#course-fee`,
      },
    },
  }
}

/**
 * The visitor's copy and the staff alert for a programme-finder plan (M23).
 * Nothing is sent on WhatsApp automatically: the staff alert opens a chat with
 * the plan ready to send. No prices.
 */
function finderPlanEmail({
  kind,
  inquiry,
  course,
  batch,
  locale,
  brand,
  staffTo,
}: {
  kind: EmailKind
  inquiry: Inquiry
  course: Course | null
  batch: Batch | null
  locale: Locale
  brand: string
  staffTo: string | null
}): Built | null {
  const messages = catalogs[locale]
  const t = createTranslator({ locale, messages, namespace: 'emails' })
  const tq = createTranslator({ locale, messages, namespace: 'finder.questions' })
  const tl = createTranslator({ locale, messages, namespace: 'labels' })
  const format = createFormat(locale)
  const finder = inquiry.finder
  if (!course || !finder?.level || !finder.batchType) return null
  const level = tl(`level.${finder.level}`)
  const type = tl(`batchType.${finder.batchType}`)
  const weeks = levelWeeks(course.phases, finder.level)
  const batchLine = batch
    ? t('finderPlan.batchValue', {
        type,
        days: format.dayPattern((batch.weekdays ?? []) as Weekday[]),
        time: format.zonedTimeRange(
          batch.startTime,
          batch.durationMinutes,
          batch.timezone,
          batch.startDate,
        ),
      })
    : t('finderPlan.batchNone', { type })
  const start = batch ? format.startDay(batch.startDate) : t('finderPlan.notScheduled')
  const planUrl = `${env.NEXT_PUBLIC_SERVER_URL}${planHref(course.slug ?? '', {
    level: finder.level,
    type: finder.batchType,
    batch: batch?.code ?? null,
  })}`
  const phone = formatIndianMobile(inquiry.phone ?? '')
  const corrected = !!finder.correctedAt
  const answers = FINDER_QUESTIONS.flatMap((question) => {
    const answer = finder[question]
    return answer
      ? [
          t('finderPlan.answer', {
            question: tq(`${question}.short`),
            answer: tq(`${question}.options.${answer}.phrase` as never),
          }),
        ]
      : []
  }).join(t('finderPlan.separator'))
  const facts = [
    { label: t('factProgramme'), value: course.title },
    { label: t('factLevel'), value: t('finderPlan.levelValue', { level, weeks }) },
    { label: t('factBatch'), value: batchLine },
    { label: t('factNextBatch'), value: start },
  ]
  const firstName = inquiry.name.trim().split(/\s+/)[0] ?? inquiry.name

  if (kind === 'inquiry.received') {
    if (!inquiry.email) return null
    return {
      to: inquiry.email,
      subject: t('finderPlan.received.subject', { programme: course.title }),
      props: {
        preview: t('finderPlan.received.preview'),
        heading: t('finderPlan.received.heading', { name: firstName }),
        paragraphs: [
          t(corrected ? 'finderPlan.received.bodyCorrected' : 'finderPlan.received.body', {
            phone,
          }),
        ],
        facts,
        action: { label: t('finderPlan.received.action'), href: planUrl },
      },
    }
  }
  return {
    to: staffTo,
    subject: t(
      corrected ? 'finderPlan.staffAlert.subjectCorrected' : 'finderPlan.staffAlert.subject',
      { name: inquiry.name },
    ),
    props: {
      preview: t('finderPlan.staffAlert.preview', { name: inquiry.name, programme: course.title }),
      heading: t('finderPlan.staffAlert.heading', { name: inquiry.name }),
      paragraphs: [
        t('finderPlan.staffAlert.body'),
        ...(corrected ? [t('finderPlan.staffAlert.corrected')] : []),
        t('finderPlan.staffAlert.admin', { url: adminUrl('inquiries', inquiry.id) }),
      ],
      facts: [
        { label: t('factName'), value: inquiry.name },
        { label: t('factWhatsApp'), value: phone },
        { label: t('factEmail'), value: inquiry.email || t('notProvided') },
        ...facts,
        { label: t('factAnswers'), value: answers },
        ...(inquiry.timezone ? [{ label: t('factTimezone'), value: inquiry.timezone }] : []),
      ],
      action: {
        label: t('finderPlan.staffAlert.action'),
        href: whatsappHref(
          inquiry.phone ?? '',
          t('finderPlan.staffAlert.message', {
            name: firstName,
            brand,
            programme: course.title,
            level,
            type,
            start,
            url: planUrl,
          }),
        ),
      },
    },
  }
}

/** Compose and send. Skipped emails (null) are a normal outcome, not an error. */
export async function deliverEmail(
  payload: Payload,
  kind: EmailKind,
  refId: number,
  toUserId?: number,
): Promise<'sent' | 'skipped'> {
  const email = await composeEmail(payload, kind, refId, defaultLocale, new Date(), toUserId)
  if (!email) return 'skipped'
  await payload.sendEmail(email)
  return 'sent'
}
