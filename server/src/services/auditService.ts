import { Request } from 'express';
import { prisma } from '../config/db';

/**
 * Phase 6A step 4: audit logging.
 * Security/operational events are recorded with actor, action, entity and
 * before/after snapshots. Passwords/tokens are stripped recursively so they
 * can never land in the audit trail.
 */

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'currentpassword',
  'newpassword',
  'adminpassword',
  'passwordhash',
  'hash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'secret',
  'jwt_secret',
]);

export function sanitizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item));
  }
  if (value && typeof value === 'object') {
    if (value instanceof Date) return value.toISOString();
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
      out[key] = sanitizeAuditValue(val);
    }
    return out;
  }
  return value;
}

export function getClientIp(req?: Request | null): string | null {
  if (!req) return null;
  return req.ip || req.socket?.remoteAddress || null;
}

type AuditClient = typeof prisma | any;

export async function recordAudit(client: AuditClient, entry: AuditEntry): Promise<void> {
  try {
    await client.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        summary: entry.summary || '',
        before: entry.before === undefined ? undefined : (sanitizeAuditValue(entry.before) as any),
        after: entry.after === undefined ? undefined : (sanitizeAuditValue(entry.after) as any),
        ip: entry.ip ?? null,
      },
    });
  } catch (error) {
    // Audit writes must never break the underlying operation (e.g. login).
    console.error('[Audit] Failed to record audit entry:', entry.action, error);
  }
}

/** Convenience snapshot of the permission-relevant user fields. */
export function userAuditSnapshot(user: {
  name?: string | null;
  email?: string | null;
  isAdmin?: boolean | null;
  hasPoAccess?: boolean | null;
  hasImsAccess?: boolean | null;
}) {
  return {
    name: user.name ?? null,
    email: user.email ?? null,
    isAdmin: user.isAdmin ?? null,
    hasPoAccess: user.hasPoAccess ?? null,
    hasImsAccess: user.hasImsAccess ?? null,
  };
}
