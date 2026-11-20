import type { PayloadRequest } from 'payload'

export type AuditEntry = {
  req: PayloadRequest
  /** Dotted verb, e.g. `user.role_changed`, `payment.recorded`. */
  action: string
  entity: { type: string; id: number | string }
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
}

/**
 * Record an important action. Runs inside the caller's transaction (via `req`),
 * so the audit entry is saved if and only if the change itself is saved.
 * Never put secrets (password hashes, tokens) in `before` / `after`.
 */
export async function audit({ req, action, entity, before, after }: AuditEntry): Promise<void> {
  const actor = req.user?.collection === 'users' ? req.user : null

  await req.payload.create({
    collection: 'audit-logs',
    data: {
      action,
      entityType: entity.type,
      entityId: String(entity.id),
      actor: actor?.id ?? null,
      actorLabel: actor?.email ?? 'system',
      before: before ?? null,
      after: after ?? null,
    },
    overrideAccess: true,
    req,
  })
}
