import { prisma, isDbConnected } from '../config/db';
import { isEmailConfigured, sendEmailOptimized } from './emailService';
import { renderLowStockDigestEmailText, type LowStockDigestItem } from '../utils/emailTemplates';

export function isItemLowStock(item: { quantity: number; minQty?: number | null }): boolean {
  if (item.minQty === null || item.minQty === undefined) return false;
  return Number(item.quantity) <= Number(item.minQty);
}

export async function queryLowStockItems(opts?: {
  projectId?: string | null;
  isGeneral?: boolean;
  allowedProjectIds?: string[] | null; // null = admin (all projects + general)
  includeGeneral?: boolean; // Phase 5 fix 5: false excludes general stock (default true)
  search?: string;
}) {
  // Phase 5 step 4: threshold, access scope and search are combined with a
  // single Prisma AND so none of them can widen the others (in particular a
  // second OR must never overwrite the access OR).
  const andConditions: any[] = [{ minQty: { not: null } }];

  if (opts?.isGeneral) {
    andConditions.push({ projectId: null });
  } else if (opts?.projectId) {
    andConditions.push({ projectId: opts.projectId });
  } else if (opts?.allowedProjectIds !== undefined && opts.allowedProjectIds !== null) {
    if (opts.includeGeneral === false) {
      andConditions.push({ projectId: { in: opts.allowedProjectIds } });
    } else {
      andConditions.push({
        OR: [
          { projectId: { in: opts.allowedProjectIds } },
          { projectId: null },
        ],
      });
    }
  }

  if (opts?.search && opts.search.trim()) {
    const q = opts.search.trim();
    andConditions.push({
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { partNumber: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  const where: any = { AND: andConditions };

  const candidates = await prisma.inventoryItem.findMany({
    where,
    include: {
      project: { select: { id: true, name: true, code: true } },
    },
    orderBy: [{ projectId: 'asc' }, { name: 'asc' }],
  });

  return candidates.filter((item) => isItemLowStock(item));
}

/**
 * Phase 4 fix E: the last IST date (YYYY-MM-DD) a low-stock digest email was
 * successfully sent is persisted in the database (low_stock_email_states,
 * singleton row id "default") instead of in memory, so restarting the server
 * does not resend the digest on the same IST day.
 */
export async function getLastLowStockEmailDateIST(): Promise<string | null> {
  const row = await prisma.lowStockEmailState.findUnique({ where: { id: 'default' } });
  return row?.lastSentDateIST ?? null;
}

export async function recordLowStockEmailDateIST(dateStr: string): Promise<void> {
  await prisma.lowStockEmailState.upsert({
    where: { id: 'default' },
    create: { id: 'default', lastSentDateIST: dateStr },
    update: { lastSentDateIST: dateStr },
  });
}

export interface LowStockNotificationSummary {
  date: string;
  lowStockItemCount: number;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  skippedReason?: string;
}

export async function sendDailyLowStockDigest(opts?: {
  sendEmailFn?: typeof sendEmailOptimized;
  skipConfigCheck?: boolean;
  /** When true, send even if a digest was already sent today (IST). Default false. */
  force?: boolean;
}): Promise<LowStockNotificationSummary> {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  if (!isDbConnected && process.env.NODE_ENV !== 'test') {
    return {
      date: dateStr,
      lowStockItemCount: 0,
      recipientCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedReason: 'Database not connected',
    };
  }

  const lowStockItems = await queryLowStockItems();
  if (lowStockItems.length === 0) {
    return {
      date: dateStr,
      lowStockItemCount: 0,
      recipientCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedReason: 'No items at or below minQty',
    };
  }

  // Phase 4 fix E: at most one digest per IST day, persisted in the database
  // (survives restarts), unless explicitly forced.
  if (!opts?.force) {
    const lastSentDateIST = await getLastLowStockEmailDateIST();
    if (lastSentDateIST === dateStr) {
      return {
        date: dateStr,
        lowStockItemCount: lowStockItems.length,
        recipientCount: 0,
        sentCount: 0,
        failedCount: 0,
        skippedReason: 'Low-stock digest already sent today',
      };
    }
  }

  if (!opts?.skipConfigCheck && !isEmailConfigured()) {
    return {
      date: dateStr,
      lowStockItemCount: lowStockItems.length,
      recipientCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedReason: 'SMTP email service not configured',
    };
  }

  // Resolve all Admins + Project TLs from database
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { isAdmin: true },
        { memberships: { some: { role: 'TL' } } },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      isAdmin: true,
      hasImsAccess: true,
      memberships: {
        where: { role: 'TL' },
        select: { projectId: true },
      },
    },
  });

  const mailer = opts?.sendEmailFn || sendEmailOptimized;
  let recipientCount = 0;
  let sentCount = 0;
  let failedCount = 0;

  for (const user of users) {
    const email = (user.email || '').trim();
    if (!email || !email.includes('@')) continue;

    const tlProjectIds = new Set(user.memberships.map((m) => m.projectId));
    const scopedItems = lowStockItems.filter((item) => {
      if (user.isAdmin) return true;
      if (item.projectId && tlProjectIds.has(item.projectId)) return true;
      if (!item.projectId && user.hasImsAccess && tlProjectIds.size > 0) return true;
      return false;
    });

    if (scopedItems.length === 0) continue;
    recipientCount++;

    const digestItems: LowStockDigestItem[] = scopedItems.map((item) => ({
      name: item.name,
      partNumber: item.partNumber,
      quantity: Number(item.quantity),
      minQty: Number(item.minQty),
      unit: item.unit,
      projectName: item.project?.name || null,
      projectCode: item.project?.code || null,
    }));

    const text = renderLowStockDigestEmailText({
      recipientName: user.name,
      items: digestItems,
      dateStr,
    });

    const result = await mailer({
      to: email,
      subject: `[IMS Low Stock Alert] ${scopedItems.length} item${scopedItems.length === 1 ? '' : 's'} below minimum (${dateStr})`,
      text,
    });

    sentCount += result.successCount;
    failedCount += result.failedCount;
  }

  // Phase 4 fix E: persist today's IST date only when at least one email was
  // actually sent, so a fully-failed run can be retried later the same day.
  if (sentCount > 0) {
    await recordLowStockEmailDateIST(dateStr);
  }

  return {
    date: dateStr,
    lowStockItemCount: lowStockItems.length,
    recipientCount,
    sentCount,
    failedCount,
  };
}
