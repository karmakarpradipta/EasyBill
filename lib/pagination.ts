import { and, eq, gt, ilike, or, type AnyColumn, type SQL } from "drizzle-orm";
import { z } from "zod";

export const INFINITE_PAGE_SIZE = 20;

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

/**
 * Escapes SQL `LIKE` / `ILIKE` wildcard characters in user search input.
 */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Builds a Drizzle SQL predicate requiring every whitespace-separated word in
 * `query` to match at least one of the given columns case-insensitively.
 */
export function buildTokenSearchClause(
  query: string,
  columns: AnyColumn[],
): SQL | undefined {
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0 || columns.length === 0) return undefined;

  const perToken = tokens
    .map((token) => {
      const pattern = `%${escapeLike(token)}%`;
      return or(...columns.map((col) => ilike(col, pattern)));
    })
    .filter((clause): clause is SQL => Boolean(clause));

  return perToken.length > 0 ? and(...perToken) : undefined;
}
