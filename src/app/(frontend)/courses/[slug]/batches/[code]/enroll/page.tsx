import { notFound, permanentRedirect } from 'next/navigation'

import { enrolPath } from '@/modules/catalog/programmes'

type Props = PageProps<'/courses/[slug]/batches/[code]/enroll'>

const SAFE = /^[a-z0-9-]{1,120}$/i

/** The old checkout address (before M25): a permanent redirect to step 1 of enrolling in that batch (D78). */
export default async function OldEnrollPage({ params }: Props) {
  const { slug, code } = await params
  if (!SAFE.test(slug) || !SAFE.test(code)) notFound()
  permanentRedirect(enrolPath(slug, code))
}
