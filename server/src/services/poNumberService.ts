import { randomUUID } from 'crypto';
import { Prisma } from '../../prisma/client';

/**
 * Central configuration for MIPL PO numbering.
 * Edit these values in one place to change prefix, default project code,
 * zero-padding width, separator, or fiscal calendar rules.
 */
export const PO_NUMBER_CONFIG = {
  prefix: 'MIPL/PO',
  defaultProjectCode: 'GEN',
  seqPadLength: 3,
  separator: '/',
  timeZone: 'Asia/Kolkata',
  fiscalStartMonth: 4, // April (1-indexed)
  tempPrefix: 'TMP/PO',
} as const;

export interface ParsedPoNumber {
  prefix: string;
  fiscalYear: string;
  projectCode: string;
  seq: number;
}

export interface FormatPoNumberInput {
  fiscalYear: string;
  projectCode?: string | null;
  seq: number;
  prefix?: string;
}

/**
 * Normalizes an optional project code, falling back to PO_NUMBER_CONFIG.defaultProjectCode ("GEN").
 */
export function normalizeProjectCode(code?: string | null): string {
  if (!code) return PO_NUMBER_CONFIG.defaultProjectCode;
  const cleaned = code
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/\//g, '');
  return cleaned.length > 0 ? cleaned : PO_NUMBER_CONFIG.defaultProjectCode;
}

/**
 * Formats a final PO number: e.g. MIPL/PO/2026-27/GEN/007
 */
export function formatPoNumber({
  fiscalYear,
  projectCode,
  seq,
  prefix = PO_NUMBER_CONFIG.prefix,
}: FormatPoNumberInput): string {
  if (!Number.isInteger(seq) || seq < 1) {
    throw new Error(`Invalid PO sequence number: ${seq}`);
  }
  const normalizedCode = normalizeProjectCode(projectCode);
  const paddedSeq = String(seq).padStart(PO_NUMBER_CONFIG.seqPadLength, '0');
  return [prefix, fiscalYear, normalizedCode, paddedSeq].join(PO_NUMBER_CONFIG.separator);
}

/**
 * Parses a PO number matching the configured format: <prefix>/<YYYY-YY>/<CODE>/<seq>
 * Returns null for drafts (TMP/PO/...) or legacy formats that do not match.
 */
export function parsePoNumber(poNumber: string): ParsedPoNumber | null {
  if (!poNumber || typeof poNumber !== 'string') return null;
  const trimmed = poNumber.trim();
  const sep = PO_NUMBER_CONFIG.separator;
  const prefixWithSep = `${PO_NUMBER_CONFIG.prefix}${sep}`;
  if (!trimmed.startsWith(prefixWithSep)) return null;

  const remainder = trimmed.slice(prefixWithSep.length);
  const parts = remainder.split(sep);
  if (parts.length !== 3) return null;

  const [fiscalYear, rawCode, rawSeq] = parts;
  const fyMatch = /^(\d{4})-(\d{2})$/.exec(fiscalYear);
  if (!fyMatch) return null;

  const startYear = Number(fyMatch[1]);
  const expectedEndShort = String((startYear + 1) % 100).padStart(2, '0');
  if (fyMatch[2] !== expectedEndShort) return null;

  const projectCode = normalizeProjectCode(rawCode);
  if (!rawCode || !/^[A-Z0-9_-]+$/i.test(rawCode.trim())) return null;

  if (!/^\d+$/.test(rawSeq)) return null;
  const seq = Number.parseInt(rawSeq, 10);
  if (!Number.isSafeInteger(seq) || seq < 1) return null;

  return {
    prefix: PO_NUMBER_CONFIG.prefix,
    fiscalYear,
    projectCode,
    seq,
  };
}

/**
 * Extracts calendar year, month (1-12), and day in Asia/Kolkata (IST).
 */
export function getIstDateParts(dateInput: Date | string = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  let date: Date;
  if (dateInput instanceof Date) {
    date = dateInput;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    date = new Date(`${dateInput.trim()}T00:00:00+05:30`);
  } else {
    date = new Date(dateInput);
  }

  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date provided for fiscal year computation: ${String(dateInput)}`);
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PO_NUMBER_CONFIG.timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);

  return { year, month, day };
}

/**
 * Computes the Indian Financial Year (April–March) in Asia/Kolkata time.
 * Examples:
 *  - 15 Feb 2027 IST -> "2026-27"
 *  - 31 Mar 2027 23:59:59 IST -> "2026-27"
 *  - 01 Apr 2027 00:00:00 IST -> "2027-28"
 */
export function getIndianFiscalYear(dateInput: Date | string = new Date()): string {
  const { year, month } = getIstDateParts(dateInput);
  const startYear = month >= PO_NUMBER_CONFIG.fiscalStartMonth ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

/**
 * Resolves a PO's project code from an explicit projectId (in DB) or explicit projectCode,
 * defaulting to "GEN" when neither is set.
 */
export async function resolvePoProjectCode(
  tx: Prisma.TransactionClient,
  opts: { projectId?: string | null; projectCode?: string | null }
): Promise<{ projectId: string | null; projectCode: string }> {
  if (opts.projectId) {
    const project = await tx.project.findUnique({
      where: { id: opts.projectId },
      select: { id: true, code: true },
    });
    if (project) {
      return {
        projectId: project.id,
        projectCode: normalizeProjectCode(project.code),
      };
    }
  }
  return {
    projectId: null,
    projectCode: normalizeProjectCode(opts.projectCode),
  };
}

/**
 * Atomically increments and returns the next sequence number for (fiscalYear, prefix, projectCode)
 * inside a Prisma transaction using PostgreSQL row-level locking on INSERT ... ON CONFLICT DO UPDATE.
 * Numbers never repeat, even if previous POs are cancelled or soft-deleted.
 */
export async function allocateNextPoNumber(
  tx: Prisma.TransactionClient,
  opts: {
    projectId?: string | null;
    projectCode?: string | null;
    date?: Date | string;
  } = {}
): Promise<{
  poNumber: string;
  fiscalYear: string;
  projectId: string | null;
  projectCode: string;
  seq: number;
}> {
  const { projectId, projectCode } = await resolvePoProjectCode(tx, opts);
  const fiscalYear = getIndianFiscalYear(opts.date ?? new Date());
  const prefix = PO_NUMBER_CONFIG.prefix;

  for (let attempt = 0; attempt < 10; attempt++) {
    const rows = await tx.$queryRaw<Array<{ lastNumber: number }>>`
      INSERT INTO "po_sequences" ("id", "fiscalYear", "prefix", "projectCode", "lastNumber", "updatedAt")
      VALUES (${randomUUID()}, ${fiscalYear}, ${prefix}, ${projectCode}, 1, NOW())
      ON CONFLICT ("fiscalYear", "prefix", "projectCode")
      DO UPDATE SET
        "lastNumber" = "po_sequences"."lastNumber" + 1,
        "updatedAt" = NOW()
      RETURNING "lastNumber"
    `;

    const seq = Number(rows[0]?.lastNumber ?? 1);
    const poNumber = formatPoNumber({ fiscalYear, projectCode, seq, prefix });

    const existing = await tx.purchaseOrder.findUnique({
      where: { poNumber },
      select: { id: true },
    });
    if (!existing) {
      return { poNumber, fiscalYear, projectId, projectCode, seq };
    }
  }

  throw new Error('Failed to allocate a unique Purchase Order number after multiple attempts');
}

/**
 * If an imported PO number matches the configured MIPL/PO/<FY>/<CODE>/<seq> format,
 * bumps that FY + CODE counter in PoSequence past `seq` so future finalised POs never clash.
 */
export async function syncSequenceFromImportedPoNumber(
  tx: Prisma.TransactionClient,
  poNumber: string
): Promise<ParsedPoNumber | null> {
  const parsed = parsePoNumber(poNumber);
  if (!parsed) return null;

  await tx.$executeRaw`
    INSERT INTO "po_sequences" ("id", "fiscalYear", "prefix", "projectCode", "lastNumber", "updatedAt")
    VALUES (${randomUUID()}, ${parsed.fiscalYear}, ${parsed.prefix}, ${parsed.projectCode}, ${parsed.seq}, NOW())
    ON CONFLICT ("fiscalYear", "prefix", "projectCode")
    DO UPDATE SET
      "lastNumber" = GREATEST("po_sequences"."lastNumber", ${parsed.seq}),
      "updatedAt" = NOW()
  `;

  return parsed;
}

