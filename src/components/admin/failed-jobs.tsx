import config from '@payload-config'
import { headers } from 'next/headers'
import Link from 'next/link'
import { getPayload } from 'payload'

import { hasRole } from '@/access/roles'

/**
 * Admin dashboard notice: background jobs (mostly emails) that failed after
 * all retries, with a link to review them. Shown to admins only.
 */
export async function FailedJobs() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!hasRole(user, 'admin')) return null
  const { totalDocs } = await payload.count({
    collection: 'payload-jobs',
    where: { hasError: { equals: true } },
    overrideAccess: true,
  })
  if (!totalDocs) return null
  return (
    <div
      role="status"
      style={{
        border: '2px solid var(--theme-error-500)',
        borderRadius: 'var(--style-radius-m)',
        padding: '12px 16px',
        marginBottom: '24px',
      }}
    >
      <strong>
        {totalDocs === 1 ? '1 background job failed' : `${totalDocs} background jobs failed`}
      </strong>{' '}
      (usually emails that could not be sent after five tries).{' '}
      <Link href="/admin/collections/payload-jobs?where[hasError][equals]=true">Review them</Link>
    </div>
  )
}
