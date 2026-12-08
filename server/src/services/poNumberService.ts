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
