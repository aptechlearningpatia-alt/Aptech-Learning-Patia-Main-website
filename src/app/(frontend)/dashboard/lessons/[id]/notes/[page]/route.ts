import config from '@payload-config'
import { createTranslator } from 'next-intl'
import { getPayload } from 'payload'

import { defaultLocale } from '@/i18n/config'
import { createFormat } from '@/i18n/format'
import { catalogs } from '@/i18n/messages'
import { DEFAULT_TIMEZONE, todayIn } from '@/lib/time'
import { watermarkImage } from '@/lib/watermark'
import { sessionHeaders } from '@/modules/accounts/current-user'
import { openNotePage } from '@/modules/learning/lesson-materials'

/** Never stored anywhere, never sent on as a referrer, never embedded by another site. */
const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
}

/**
 * One page of a lesson's notes as an image, watermarked on the fly for the
 * signed-in viewer (name and student ID across the page; name, ID and today's
 * date in a strip below it). Only with the short-lived `t` token the notes route
 * issued to this same viewer for this page: signed out → 401; a missing,
 * tampered, expired or someone else's token → 403. Nothing is cached.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<'/dashboard/lessons/[id]/notes/[page]'>,
) {
  const { id, page } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: sessionHeaders(request.headers) })
  if (!user) return new Response(null, { status: 401, headers: PRIVATE })
  const token = new URL(request.url).searchParams.get('t')
  const result = await openNotePage(payload, user, Number(id), Number(page), token)
  if (!result.ok)
    return new Response(null, { status: result.reason === 'invalid' ? 403 : 404, headers: PRIVATE })

  const t = createTranslator({
    locale: defaultLocale,
    messages: catalogs[defaultLocale],
    namespace: 'lesson.notes',
  })
  const date = createFormat(defaultLocale).date(
    todayIn(user.timezone || DEFAULT_TIMEZONE, new Date()),
  )
  const who = [user.name, user.studentId].filter(Boolean).join(t('separator'))
  const body = await watermarkImage(result.bytes, {
    stamp: who,
    footer: [t('footer'), [who, date].join(t('separator'))],
  })
  return new Response(new Uint8Array(body), {
    headers: { ...PRIVATE, 'Content-Type': 'image/webp', 'Content-Disposition': 'inline' },
  })
}
