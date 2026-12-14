import { and, eq, gt, ilike, or, type AnyColumn, type SQL } from "drizzle-orm";
import { z } from "zod";

export const INFINITE_PAGE_SIZE = 20;
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface ParsedListSearchParams {
  q: string;
}

function readSingleParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Normalizes `?q=` URL search parameters for infinite-scrolled lists.
 */
export function parseListSearchParams(
  params: Record<string, string | string[] | undefined>,
): ParsedListSearchParams {
  const q = (readSingleParam(params.q) ?? "").trim();

  return { q };
}

/**
 * Clamps requested API page limits between `1` and `maxLimit` (`100`).
 */
export function parseInfiniteLimit(
  rawLimit: string | null | undefined,
  defaultLimit = INFINITE_PAGE_SIZE,
  maxLimit = 100,
): number {
  const parsed = Number.parseInt(rawLimit ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return defaultLimit;
  }
  return Math.min(parsed, maxLimit);
}

/**
 * Encodes a cursor payload as URL-safe base64 JSON.
 */
export function encodeCursorPayload(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/**
 * Decodes and validates a URL-safe base64 JSON cursor against a Zod schema.
 */
export function decodeCursorPayload<T>(
  rawCursor: string | null | undefined,
  schema: z.ZodType<T>,
): T | null {
  if (!rawCursor) return null;
  try {
    const json = Buffer.from(rawCursor, "base64url").toString("utf8");
    const parsed = schema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const nameCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
});

export type NameCursor = z.infer<typeof nameCursorSchema>;

/**
 * Keyset predicate matching `ORDER BY name ASC, id ASC`.
 */
export function buildNameCursorClause(
  nameCol: AnyColumn,
  idCol: AnyColumn,
  cursor: NameCursor | null,
): SQL | undefined {
  if (!cursor) return undefined;

  return or(
    gt(nameCol, cursor.name),
    and(eq(nameCol, cursor.name), gt(idCol, cursor.id)),
  );
}

const ISO_CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PG_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/;
const MAX_SEARCH_QUERY_CHARS = 120;
const MAX_SEARCH_TOKENS = 8;

/**
 * Validates that `YYYY-MM-DD` represents a real calendar date (rejecting e.g. `2026-02-30`).
 */
export function isValidCalendarDate(isoDate: string): boolean {
  if (!ISO_CALENDAR_DATE_REGEX.test(isoDate)) return false;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Validates that a cursor timestamp string is safe and parseable before casting in SQL.
 */
export function isValidPgTimestamp(value: string): boolean {
  const trimmed = value.trim();
  if (!PG_TIMESTAMP_REGEX.test(trimmed)) return false;
  const normalized = (trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T"))
    .replace(/([+-]\d{2})$/, "$1:00");
  return !Number.isNaN(Date.parse(normalized));
}

/**
 * Splits large ID lists into chunks to stay safely below PostgreSQL's 65,535 parameter limit.
 */
export function chunkArray<T>(items: T[], chunkSize = 2000): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Escapes SQL `LIKE` / `ILIKE` wildcard characters in user search input.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Builds a Drizzle SQL predicate requiring every whitespace-separated word in
 * `query` (capped to avoid excessive OR clauses) to match at least one column.
 */
export function buildTokenSearchClause(
  query: string,
  columns: AnyColumn[],
): SQL | undefined {
  const tokens = query
    .trim()
    .slice(0, MAX_SEARCH_QUERY_CHARS)
    .split(/\s+/)
    .filter((token) => token.length > 0)
    .slice(0, MAX_SEARCH_TOKENS);
  if (tokens.length === 0 || columns.length === 0) return undefined;

  const perToken = tokens
    .map((token) => {
      const pattern = `%${escapeLike(token)}%`;
      return or(...columns.map((col) => ilike(col, pattern)));
    })
    .filter((clause): clause is SQL => Boolean(clause));

  return perToken.length > 0 ? and(...perToken) : undefined;
}
