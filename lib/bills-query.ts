import { cacheLife, cacheTag } from "next/cache";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { bills, markets } from "@/db/schema";
import {
  formatDate,
  formatTimestamp,
  getLocalizedName,
  type Language,
} from "@/lib/i18n";
import {
  buildTokenSearchClause,
  isValidCalendarDate,
  isValidPgTimestamp,
  ISO_DATE_REGEX,
  UUID_REGEX,
} from "@/lib/pagination";

export const BILLS_INFINITE_PAGE_SIZE = 20;

export interface BillListRow {
  id: string;
  billNumber: string;
  billDateLabel: string;
  customerName: string;
  customerPhone: string | null;
  marketName: string;
  totalAmount: string;
  isSoftDeleted: boolean;
  deletedAtLabel: string | null;
}

export interface BillFilterMarket {
  id: string;
  name: string;
  nameBn: string | null;
}

export interface ParsedBillsFilterParams {
  q: string;
  fromDate: string;
  toDate: string;
  marketId: string;
}

const cursorPayloadSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("active"),
    billDate: z
      .string()
      .regex(ISO_DATE_REGEX)
      .refine((v) => isValidCalendarDate(v), "Invalid date"),
    createdAt: z
      .string()
      .min(1)
      .refine((v) => isValidPgTimestamp(v), "Invalid timestamp"),
    id: z.string().uuid(),
  }),
  z.object({
    mode: z.literal("trash"),
    sortTs: z
      .string()
      .min(1)
      .refine((v) => isValidPgTimestamp(v), "Invalid timestamp"),
    createdAt: z
      .string()
      .min(1)
      .refine((v) => isValidPgTimestamp(v), "Invalid timestamp"),
    id: z.string().uuid(),
  }),
]);

type BillCursorPayload = z.infer<typeof cursorPayloadSchema>;

function encodeCursor(payload: BillCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeCursor(
  rawCursor: string | null | undefined,
  expectedMode: "active" | "trash",
): BillCursorPayload | null {
  if (!rawCursor) return null;
  try {
    const json = Buffer.from(rawCursor, "base64url").toString("utf8");
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(json));
    if (!parsed.success || parsed.data.mode !== expectedMode) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function readSingleParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

/**
 * Normalizes `?q=&from=&to=&market=` search params for Bills and Trash lists.
 * If both `from` and `to` are valid and inverted, they are sorted chronologically.
 */
export function parseBillsFilterParams(
  rawParams: Record<string, string | string[] | undefined>,
): ParsedBillsFilterParams {
  const q = readSingleParam(rawParams.q).trim();
  const rawFrom = readSingleParam(rawParams.from).trim();
  const rawTo = readSingleParam(rawParams.to).trim();
  const rawMarket = readSingleParam(rawParams.market).trim();

  let fromDate =
    ISO_DATE_REGEX.test(rawFrom) && isValidCalendarDate(rawFrom) ? rawFrom : "";
  let toDate =
    ISO_DATE_REGEX.test(rawTo) && isValidCalendarDate(rawTo) ? rawTo : "";

  if (fromDate && toDate && fromDate > toDate) {
    [fromDate, toDate] = [toDate, fromDate];
  }

  const marketId = UUID_REGEX.test(rawMarket) ? rawMarket : "";

  return { q, fromDate, toDate, marketId };
}

/**
 * Queries one cursor-paginated slice of either active or soft-deleted bills
 * using microsecond-accurate PostgreSQL keyset comparison.
 */
export async function queryBillsPage(input: {
  q: string;
  fromDate: string;
  toDate: string;
  marketId: string;
  trashed: boolean;
  cursor?: string | null;
  limit?: number;
  lang: Language;
}): Promise<{
  items: BillListRow[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const limit = Math.min(Math.max(1, input.limit ?? BILLS_INFINITE_PAGE_SIZE), 50);
  const mode = input.trashed ? "trash" : "active";
  const parsedCursor = decodeCursor(input.cursor, mode);

  const filters: SQL[] = [eq(bills.isSoftDeleted, input.trashed)];

  const searchClause = buildTokenSearchClause(input.q, [
    bills.billNumber,
    bills.customerName,
    bills.customerNameBn,
    bills.customerPhone,
    bills.marketName,
    bills.marketNameBn,
    bills.notes,
  ]);
  if (searchClause) {
    filters.push(searchClause);
  }
  if (input.fromDate) {
    filters.push(gte(bills.billDate, input.fromDate));
  }
  if (input.toDate) {
    filters.push(lte(bills.billDate, input.toDate));
  }
  if (input.marketId) {
    filters.push(eq(bills.marketId, input.marketId));
  }

  const trashSortCol = sql`coalesce(${bills.deletedAt}, ${bills.createdAt})`;

  if (parsedCursor) {
    if (parsedCursor.mode === "active") {
      const cursorClause = or(
        sql`${bills.billDate} < ${parsedCursor.billDate}::date`,
        and(
          sql`${bills.billDate} = ${parsedCursor.billDate}::date`,
          sql`${bills.createdAt} < ${parsedCursor.createdAt}::timestamp`,
        ),
        and(
          sql`${bills.billDate} = ${parsedCursor.billDate}::date`,
          sql`${bills.createdAt} = ${parsedCursor.createdAt}::timestamp`,
          sql`${bills.id} < ${parsedCursor.id}::uuid`,
        ),
      );
      if (cursorClause) filters.push(cursorClause);
    } else {
      const cursorClause = or(
        sql`${trashSortCol} < ${parsedCursor.sortTs}::timestamp`,
        and(
          sql`${trashSortCol} = ${parsedCursor.sortTs}::timestamp`,
          sql`${bills.createdAt} < ${parsedCursor.createdAt}::timestamp`,
        ),
        and(
          sql`${trashSortCol} = ${parsedCursor.sortTs}::timestamp`,
          sql`${bills.createdAt} = ${parsedCursor.createdAt}::timestamp`,
          sql`${bills.id} < ${parsedCursor.id}::uuid`,
        ),
      );
      if (cursorClause) filters.push(cursorClause);
    }
  }

  const rows = await db
    .select({
      id: bills.id,
      billNumber: bills.billNumber,
      billDate: bills.billDate,
      customerName: bills.customerName,
      customerNameBn: bills.customerNameBn,
      customerPhone: bills.customerPhone,
      marketName: bills.marketName,
      marketNameBn: bills.marketNameBn,
      totalAmount: bills.totalAmount,
      isSoftDeleted: bills.isSoftDeleted,
      deletedAt: bills.deletedAt,
      createdAtText: sql<string>`${bills.createdAt}::text`,
      trashSortText: sql<string>`${trashSortCol}::text`,
    })
    .from(bills)
    .where(and(...filters))
    .orderBy(
      ...(input.trashed
        ? [desc(trashSortCol), desc(bills.createdAt), desc(bills.id)]
        : [desc(bills.billDate), desc(bills.createdAt), desc(bills.id)]),
    )
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows[pageRows.length - 1];

  const nextCursor =
    hasMore && lastRow
      ? input.trashed
        ? encodeCursor({
            mode: "trash",
            sortTs: lastRow.trashSortText,
            createdAt: lastRow.createdAtText,
            id: lastRow.id,
          })
        : encodeCursor({
            mode: "active",
            billDate: lastRow.billDate,
            createdAt: lastRow.createdAtText,
            id: lastRow.id,
          })
      : null;

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      billNumber: row.billNumber,
      billDateLabel: formatDate(`${row.billDate}T00:00:00Z`, input.lang),
      customerName: getLocalizedName(row.customerName, row.customerNameBn, input.lang),
      customerPhone: row.customerPhone ?? null,
      marketName: getLocalizedName(row.marketName, row.marketNameBn, input.lang),
      totalAmount: row.totalAmount,
      isSoftDeleted: row.isSoftDeleted,
      deletedAtLabel: row.deletedAt
        ? formatTimestamp(row.deletedAt, input.lang)
        : null,
    })),
    nextCursor,
    hasMore,
  };
}

export async function getBillFilterMarkets(): Promise<BillFilterMarket[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("markets");

  const rows = await db
    .select({
      id: markets.id,
      name: markets.name,
      nameBn: markets.nameBn,
    })
    .from(markets)
    .where(eq(markets.isSoftDeleted, false))
    .orderBy(asc(markets.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
  }));
}

export async function getTrashedBillsCount(): Promise<number> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(bills)
    .where(eq(bills.isSoftDeleted, true));
  return total;
}
