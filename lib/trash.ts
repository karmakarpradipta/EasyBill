import {
  and,
  count,
  desc,
  eq,
  inArray,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import {
  billItems,
  bills,
  customers,
  markets,
  productPackUnits,
  products,
  units,
} from "@/db/schema";
import { formatDate, getLocalizedName, type Language } from "@/lib/i18n";
import { ISO_DATE_REGEX } from "@/lib/loadsheet-data";
import { formatInr } from "@/lib/money";
import { buildTokenSearchClause } from "@/lib/pagination";

export const TRASH_INFINITE_PAGE_SIZE = 20;

export type TrashItemType =
  | "bill"
  | "customer"
  | "product"
  | "unit"
  | "market";

export type TrashTypeFilter = "all" | TrashItemType;

export interface TrashDependencyCounts {
  customers: number;
  products: number;
  bills: number;
}

export interface UniversalTrashItem {
  key: string;
  id: string;
  type: TrashItemType;
  title: string;
  subtitle: string;
  amountLabel: string | null;
  deletedAtIso: string;
  deletedAtLabel: string;
  dependencyCounts: TrashDependencyCounts;
}

export interface TrashCountsByType {
  all: number;
  bill: number;
  customer: number;
  product: number;
  unit: number;
  market: number;
}

const trashTypeSchema = z.enum([
  "bill",
  "customer",
  "product",
  "unit",
  "market",
]);

const trashCursorSchema = z.object({
  sortTs: z.string().min(1),
  type: trashTypeSchema,
  id: z.string().uuid(),
});

type TrashCursorPayload = z.infer<typeof trashCursorSchema>;

function encodeTrashCursor(payload: TrashCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodeTrashCursor(
  rawCursor: string | null | undefined,
): TrashCursorPayload | null {
  if (!rawCursor) return null;
  try {
    const json = Buffer.from(rawCursor, "base64url").toString("utf8");
    const parsed = trashCursorSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function parseTrashTypeFilter(
  raw: string | string[] | undefined,
): TrashTypeFilter {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const parsed = trashTypeSchema.safeParse(val);
  return parsed.success ? parsed.data : "all";
}

export interface ParsedTrashFilterParams {
  q: string;
  type: TrashTypeFilter;
  fromDate: string;
  toDate: string;
}

function readSingleParam(val: string | string[] | undefined): string {
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

/**
 * Normalizes `?q=&type=&from=&to=` search params for Trash.
 * If both `from` and `to` are valid and inverted, they are sorted chronologically.
 */
export function parseTrashFilterParams(
  rawParams: Record<string, string | string[] | undefined>,
): ParsedTrashFilterParams {
  const q = readSingleParam(rawParams.q).trim();
  const type = parseTrashTypeFilter(rawParams.type);
  const rawFrom = readSingleParam(rawParams.from).trim();
  const rawTo = readSingleParam(rawParams.to).trim();

  let fromDate = ISO_DATE_REGEX.test(rawFrom) ? rawFrom : "";
  let toDate = ISO_DATE_REGEX.test(rawTo) ? rawTo : "";

  if (fromDate && toDate && fromDate > toDate) {
    [fromDate, toDate] = [toDate, fromDate];
  }

  return { q, type, fromDate, toDate };
}

function buildTrashDatePredicates(
  sortCol: SQL,
  fromDate?: string,
  toDate?: string,
): SQL[] {
  const preds: SQL[] = [];
  if (fromDate) {
    preds.push(sql`${sortCol} >= ${`${fromDate}T00:00:00.000Z`}::timestamp`);
  }
  if (toDate) {
    preds.push(sql`${sortCol} < (${toDate}::date + interval '1 day')`);
  }
  return preds;
}

function buildCrossTableCursorPredicate(
  sortCol: SQL,
  idCol: AnyColumn,
  fixedType: TrashItemType,
  cursor: TrashCursorPayload | null,
): SQL | undefined {
  if (!cursor) return undefined;

  if (fixedType < cursor.type) {
    return sql`${sortCol} < ${cursor.sortTs}::timestamp`;
  }
  if (fixedType === cursor.type) {
    return sql`(${sortCol} < ${cursor.sortTs}::timestamp OR (${sortCol} = ${cursor.sortTs}::timestamp AND ${idCol} < ${cursor.id}::uuid))`;
  }
  return sql`${sortCol} <= ${cursor.sortTs}::timestamp`;
}

export async function getTrashCountsByType(): Promise<TrashCountsByType> {
  const [[b], [c], [p], [u], [m]] = await Promise.all([
    db
      .select({ total: count() })
      .from(bills)
      .where(eq(bills.isSoftDeleted, true)),
    db
      .select({ total: count() })
      .from(customers)
      .where(eq(customers.isSoftDeleted, true)),
    db
      .select({ total: count() })
      .from(products)
      .where(eq(products.isSoftDeleted, true)),
    db
      .select({ total: count() })
      .from(units)
      .where(eq(units.isSoftDeleted, true)),
    db
      .select({ total: count() })
      .from(markets)
      .where(eq(markets.isSoftDeleted, true)),
  ]);

  const bill = b?.total ?? 0;
  const customer = c?.total ?? 0;
  const product = p?.total ?? 0;
  const unit = u?.total ?? 0;
  const market = m?.total ?? 0;

  return {
    all: bill + customer + product + unit + market,
    bill,
    customer,
    product,
    unit,
    market,
  };
}

export async function getTotalTrashCount(): Promise<number> {
  const counts = await getTrashCountsByType();
  return counts.all;
}

/**
 * Queries a unified, cursor-paginated slice of trashed Bills, Customers,
 * Products, Units, and Markets sorted deterministically by `(deletedAt DESC, type ASC, id DESC)`.
 */
export async function queryUniversalTrash(input: {
  q: string;
  type: TrashTypeFilter;
  fromDate?: string;
  toDate?: string;
  cursor?: string | null;
  limit?: number;
  lang: Language;
}): Promise<{
  items: UniversalTrashItem[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const limit = Math.min(Math.max(1, input.limit ?? TRASH_INFINITE_PAGE_SIZE), 50);
  const fetchLimit = limit + 1;
  const cursor = decodeTrashCursor(input.cursor);

  const include = (t: TrashItemType) =>
    input.type === "all" || input.type === t;

  interface CandidateRow {
    item: UniversalTrashItem;
    sortTs: string;
  }

  const billSortCol = sql`coalesce(${bills.deletedAt}, ${bills.createdAt})`;
  const customerSortCol = sql`coalesce(${customers.deletedAt}, ${customers.createdAt})`;
  const productSortCol = sql`coalesce(${products.deletedAt}, ${products.createdAt})`;
  const unitSortCol = sql`coalesce(${units.deletedAt}, ${units.createdAt})`;
  const marketSortCol = sql`coalesce(${markets.deletedAt}, ${markets.createdAt})`;

  const [billRows, customerRows, productRows, unitRows, marketRows] =
    await Promise.all([
      include("bill")
        ? (() => {
            const filters: SQL[] = [
              eq(bills.isSoftDeleted, true),
              ...buildTrashDatePredicates(
                billSortCol,
                input.fromDate,
                input.toDate,
              ),
            ];
            const search = buildTokenSearchClause(input.q, [
              bills.billNumber,
              bills.customerName,
              bills.customerNameBn,
              bills.customerPhone,
              bills.marketName,
              bills.marketNameBn,
              bills.notes,
            ]);
            if (search) filters.push(search);
            const cur = buildCrossTableCursorPredicate(
              billSortCol,
              bills.id,
              "bill",
              cursor,
            );
            if (cur) filters.push(cur);

            return db
              .select({
                id: bills.id,
                billNumber: bills.billNumber,
                billDate: bills.billDate,
                customerName: bills.customerName,
                customerNameBn: bills.customerNameBn,
                marketName: bills.marketName,
                marketNameBn: bills.marketNameBn,
                totalAmount: bills.totalAmount,
                deletedAt: bills.deletedAt,
                createdAt: bills.createdAt,
                sortTs: sql<string>`${billSortCol}::text`,
              })
              .from(bills)
              .where(and(...filters))
              .orderBy(desc(billSortCol), desc(bills.id))
              .limit(fetchLimit);
          })()
        : Promise.resolve([]),

      include("customer")
        ? (() => {
            const filters: SQL[] = [
              eq(customers.isSoftDeleted, true),
              ...buildTrashDatePredicates(
                customerSortCol,
                input.fromDate,
                input.toDate,
              ),
            ];
            const search = buildTokenSearchClause(input.q, [
              customers.name,
              customers.nameBn,
              customers.phone,
              customers.email,
              markets.name,
              markets.nameBn,
            ]);
            if (search) filters.push(search);
            const cur = buildCrossTableCursorPredicate(
              customerSortCol,
              customers.id,
              "customer",
              cursor,
            );
            if (cur) filters.push(cur);

            return db
              .select({
                id: customers.id,
                name: customers.name,
                nameBn: customers.nameBn,
                phone: customers.phone,
                marketName: markets.name,
                marketNameBn: markets.nameBn,
                deletedAt: customers.deletedAt,
                createdAt: customers.createdAt,
                sortTs: sql<string>`${customerSortCol}::text`,
                billCount: sql<number>`(select count(*)::int from ${bills} where ${bills.customerId} = ${customers.id})`,
              })
              .from(customers)
              .innerJoin(markets, eq(customers.marketId, markets.id))
              .where(and(...filters))
              .orderBy(desc(customerSortCol), desc(customers.id))
              .limit(fetchLimit);
          })()
        : Promise.resolve([]),

      include("product")
        ? (() => {
            const filters: SQL[] = [
              eq(products.isSoftDeleted, true),
              ...buildTrashDatePredicates(
                productSortCol,
                input.fromDate,
                input.toDate,
              ),
            ];
            const search = buildTokenSearchClause(input.q, [
              products.name,
              products.nameBn,
              units.name,
              units.nameBn,
              units.symbol,
            ]);
            if (search) filters.push(search);
            const cur = buildCrossTableCursorPredicate(
              productSortCol,
              products.id,
              "product",
              cursor,
            );
            if (cur) filters.push(cur);

            return db
              .select({
                id: products.id,
                name: products.name,
                nameBn: products.nameBn,
                defaultRate: products.defaultRate,
                baseUnitName: units.name,
                baseUnitNameBn: units.nameBn,
                baseUnitSymbol: units.symbol,
                deletedAt: products.deletedAt,
                createdAt: products.createdAt,
                sortTs: sql<string>`${productSortCol}::text`,
                billCount: sql<number>`(select count(distinct ${billItems.billId})::int from ${billItems} where ${billItems.productId} = ${products.id})`,
                packCount: sql<number>`(select count(*)::int from ${productPackUnits} where ${productPackUnits.productId} = ${products.id})`,
              })
              .from(products)
              .innerJoin(units, eq(products.baseUnitId, units.id))
              .where(and(...filters))
              .orderBy(desc(productSortCol), desc(products.id))
              .limit(fetchLimit);
          })()
        : Promise.resolve([]),

      include("unit")
        ? (() => {
            const filters: SQL[] = [
              eq(units.isSoftDeleted, true),
              ...buildTrashDatePredicates(
                unitSortCol,
                input.fromDate,
                input.toDate,
              ),
            ];
            const search = buildTokenSearchClause(input.q, [
              units.name,
              units.nameBn,
              units.symbol,
            ]);
            if (search) filters.push(search);
            const cur = buildCrossTableCursorPredicate(
              unitSortCol,
              units.id,
              "unit",
              cursor,
            );
            if (cur) filters.push(cur);

            return db
              .select({
                id: units.id,
                name: units.name,
                nameBn: units.nameBn,
                symbol: units.symbol,
                allowDecimal: units.allowDecimal,
                deletedAt: units.deletedAt,
                createdAt: units.createdAt,
                sortTs: sql<string>`${unitSortCol}::text`,
                productCount: sql<number>`(select count(*)::int from ${products} where ${products.baseUnitId} = ${units.id})`,
              })
              .from(units)
              .where(and(...filters))
              .orderBy(desc(unitSortCol), desc(units.id))
              .limit(fetchLimit);
          })()
        : Promise.resolve([]),

      include("market")
        ? (() => {
            const filters: SQL[] = [
              eq(markets.isSoftDeleted, true),
              ...buildTrashDatePredicates(
                marketSortCol,
                input.fromDate,
                input.toDate,
              ),
            ];
            const search = buildTokenSearchClause(input.q, [
              markets.name,
              markets.nameBn,
            ]);
            if (search) filters.push(search);
            const cur = buildCrossTableCursorPredicate(
              marketSortCol,
              markets.id,
              "market",
              cursor,
            );
            if (cur) filters.push(cur);

            return db
              .select({
                id: markets.id,
                name: markets.name,
                nameBn: markets.nameBn,
                deletedAt: markets.deletedAt,
                createdAt: markets.createdAt,
                sortTs: sql<string>`${marketSortCol}::text`,
                customerCount: sql<number>`(select count(*)::int from ${customers} where ${customers.marketId} = ${markets.id})`,
                billCount: sql<number>`(select count(*)::int from ${bills} where ${bills.marketId} = ${markets.id})`,
              })
              .from(markets)
              .where(and(...filters))
              .orderBy(desc(marketSortCol), desc(markets.id))
              .limit(fetchLimit);
          })()
        : Promise.resolve([]),
    ]);

  const candidates: CandidateRow[] = [];

  for (const row of billRows) {
    const dt = row.deletedAt ?? row.createdAt;
    const customer = getLocalizedName(
      row.customerName,
      row.customerNameBn,
      input.lang,
    );
    const market = getLocalizedName(row.marketName, row.marketNameBn, input.lang);
    const billDateLabel = formatDate(`${row.billDate}T00:00:00Z`, input.lang);
    candidates.push({
      sortTs: row.sortTs,
      item: {
        key: `bill:${row.id}`,
        id: row.id,
        type: "bill",
        title: row.billNumber,
        subtitle: `${customer} · ${market} · ${billDateLabel}`,
        amountLabel: formatInr(row.totalAmount),
        deletedAtIso: dt.toISOString(),
        deletedAtLabel: formatDate(dt, input.lang),
        dependencyCounts: { customers: 0, products: 0, bills: 0 },
      },
    });
  }

  for (const row of customerRows) {
    const dt = row.deletedAt ?? row.createdAt;
    const market = getLocalizedName(row.marketName, row.marketNameBn, input.lang);
    const subtitleParts = [market, row.phone].filter(Boolean);
    candidates.push({
      sortTs: row.sortTs,
      item: {
        key: `customer:${row.id}`,
        id: row.id,
        type: "customer",
        title: getLocalizedName(row.name, row.nameBn, input.lang),
        subtitle: subtitleParts.join(" · "),
        amountLabel: null,
        deletedAtIso: dt.toISOString(),
        deletedAtLabel: formatDate(dt, input.lang),
        dependencyCounts: {
          customers: 0,
          products: 0,
          bills: Number(row.billCount ?? 0),
        },
      },
    });
  }

  for (const row of productRows) {
    const dt = row.deletedAt ?? row.createdAt;
    const unit = getLocalizedName(
      row.baseUnitName,
      row.baseUnitNameBn,
      input.lang,
    );
    candidates.push({
      sortTs: row.sortTs,
      item: {
        key: `product:${row.id}`,
        id: row.id,
        type: "product",
        title: getLocalizedName(row.name, row.nameBn, input.lang),
        subtitle: `${unit}${row.baseUnitSymbol ? ` (${row.baseUnitSymbol})` : ""}`,
        amountLabel: formatInr(row.defaultRate),
        deletedAtIso: dt.toISOString(),
        deletedAtLabel: formatDate(dt, input.lang),
        dependencyCounts: {
          customers: 0,
          products: 0,
          bills: Number(row.billCount ?? 0),
        },
      },
    });
  }

  for (const row of unitRows) {
    const dt = row.deletedAt ?? row.createdAt;
    candidates.push({
      sortTs: row.sortTs,
      item: {
        key: `unit:${row.id}`,
        id: row.id,
        type: "unit",
        title: getLocalizedName(row.name, row.nameBn, input.lang),
        subtitle: row.symbol ? row.symbol : "",
        amountLabel: null,
        deletedAtIso: dt.toISOString(),
        deletedAtLabel: formatDate(dt, input.lang),
        dependencyCounts: {
          customers: 0,
          products: Number(row.productCount ?? 0),
          bills: 0,
        },
      },
    });
  }

  for (const row of marketRows) {
    const dt = row.deletedAt ?? row.createdAt;
    candidates.push({
      sortTs: row.sortTs,
      item: {
        key: `market:${row.id}`,
        id: row.id,
        type: "market",
        title: getLocalizedName(row.name, row.nameBn, input.lang),
        subtitle: "",
        amountLabel: null,
        deletedAtIso: dt.toISOString(),
        deletedAtLabel: formatDate(dt, input.lang),
        dependencyCounts: {
          customers: Number(row.customerCount ?? 0),
          products: 0,
          bills: Number(row.billCount ?? 0),
        },
      },
    });
  }

  candidates.sort((a, b) => {
    if (a.sortTs !== b.sortTs) {
      return a.sortTs > b.sortTs ? -1 : 1;
    }
    if (a.item.type !== b.item.type) {
      return a.item.type < b.item.type ? -1 : 1;
    }
    return a.item.id > b.item.id ? -1 : a.item.id < b.item.id ? 1 : 0;
  });

  const hasMore = candidates.length > limit;
  const page = hasMore ? candidates.slice(0, limit) : candidates;
  const last = page[page.length - 1];

  const nextCursor =
    hasMore && last
      ? encodeTrashCursor({
          sortTs: last.sortTs,
          type: last.item.type,
          id: last.item.id,
        })
      : null;

  return {
    items: page.map((entry) => entry.item),
    nextCursor,
    hasMore,
  };
}

/**
 * Computes exact total dependent records that will be permanently deleted
 * for a list of Trash items (deduplicated across selected parents and children).
 */
export async function getPermanentDeleteImpact(
  refs: Array<{ type: TrashItemType; id: string }>,
): Promise<{
  selectedCount: number;
  cascadeCustomersCount: number;
  cascadeProductsCount: number;
  cascadeBillsCount: number;
}> {
  const marketIds = refs.filter((r) => r.type === "market").map((r) => r.id);
  const customerIds = refs
    .filter((r) => r.type === "customer")
    .map((r) => r.id);
  const unitIds = refs.filter((r) => r.type === "unit").map((r) => r.id);
  const billIdSet = new Set(
    refs.filter((r) => r.type === "bill").map((r) => r.id),
  );
  const customerIdSet = new Set(customerIds);
  const productIdSet = new Set(
    refs.filter((r) => r.type === "product").map((r) => r.id),
  );

  const [marketCustomerRows, unitProductRows] = await Promise.all([
    marketIds.length > 0
      ? db
          .select({ id: customers.id })
          .from(customers)
          .where(inArray(customers.marketId, marketIds))
      : Promise.resolve([]),
    unitIds.length > 0
      ? db
          .select({ id: products.id })
          .from(products)
          .where(inArray(products.baseUnitId, unitIds))
      : Promise.resolve([]),
  ]);

  let cascadeCustomersCount = 0;
  for (const c of marketCustomerRows) {
    if (!customerIdSet.has(c.id)) {
      cascadeCustomersCount += 1;
      customerIdSet.add(c.id);
    }
  }

  let cascadeProductsCount = 0;
  for (const p of unitProductRows) {
    if (!productIdSet.has(p.id)) {
      cascadeProductsCount += 1;
      productIdSet.add(p.id);
    }
  }

  const allAffectedCustomerIds = Array.from(customerIdSet);
  const relatedBillRows =
    marketIds.length > 0 || allAffectedCustomerIds.length > 0
      ? await db
          .select({ id: bills.id, marketId: bills.marketId, customerId: bills.customerId })
          .from(bills)
          .where(
            allAffectedCustomerIds.length > 0 && marketIds.length > 0
              ? sql`(${inArray(bills.marketId, marketIds)} OR ${inArray(bills.customerId, allAffectedCustomerIds)})`
              : allAffectedCustomerIds.length > 0
                ? inArray(bills.customerId, allAffectedCustomerIds)
                : inArray(bills.marketId, marketIds),
          )
      : [];

  let cascadeBillsCount = 0;
  for (const b of relatedBillRows) {
    if (!billIdSet.has(b.id)) {
      cascadeBillsCount += 1;
      billIdSet.add(b.id);
    }
  }

  return {
    selectedCount: refs.length,
    cascadeCustomersCount,
    cascadeProductsCount,
    cascadeBillsCount,
  };
}

export interface TrashTreeNode {
  key: string;
  id: string;
  type: TrashItemType;
  title: string;
  subtitle: string;
  amountLabel: string | null;
  deletedAtIso: string;
  deletedAtLabel: string;
  parentKey: string | null;
  isCascadeDeleted: boolean;
  cascadeChildCount: number;
  totalDescendantCount: number;
  dependencyCounts: TrashDependencyCounts;
  children?: TrashTreeNode[];
}

/**
 * Loads soft-deleted records across Markets, Customers, Bills, Units, and
 * Products filtered by search query, entity type, and deleted-at date range,
 * preserving trashed ancestor branches for Chakra UI `TreeView`.
 */
export async function getUniversalTrashTree(input: {
  lang: Language;
  q?: string;
  type?: TrashTypeFilter;
  fromDate?: string;
  toDate?: string;
}): Promise<{
  rootNodes: TrashTreeNode[];
  countsByType: TrashCountsByType;
  totalCount: number;
}> {
  const { lang } = input;
  const q = input.q?.trim() ?? "";
  const type = input.type ?? "all";
  const fromDate = input.fromDate ?? "";
  const toDate = input.toDate ?? "";
  const hasQueryOrDateFilter = Boolean(q || fromDate || toDate);

  const marketSortCol = sql`coalesce(${markets.deletedAt}, ${markets.createdAt})`;
  const customerSortCol = sql`coalesce(${customers.deletedAt}, ${customers.createdAt})`;
  const billSortCol = sql`coalesce(${bills.deletedAt}, ${bills.createdAt})`;
  const unitSortCol = sql`coalesce(${units.deletedAt}, ${units.createdAt})`;
  const productSortCol = sql`coalesce(${products.deletedAt}, ${products.createdAt})`;

  const selectMarkets = (whereClause: SQL | undefined) =>
    db
      .select({
        id: markets.id,
        name: markets.name,
        nameBn: markets.nameBn,
        deletedAt: markets.deletedAt,
        createdAt: markets.createdAt,
        deletedByParentId: markets.deletedByParentId,
        customerCount: sql<number>`(select count(*)::int from ${customers} where ${customers.marketId} = ${markets.id})`,
        billCount: sql<number>`(select count(*)::int from ${bills} where ${bills.marketId} = ${markets.id})`,
      })
      .from(markets)
      .where(whereClause);

  const selectCustomers = (whereClause: SQL | undefined) =>
    db
      .select({
        id: customers.id,
        marketId: customers.marketId,
        name: customers.name,
        nameBn: customers.nameBn,
        phone: customers.phone,
        marketName: markets.name,
        marketNameBn: markets.nameBn,
        deletedAt: customers.deletedAt,
        createdAt: customers.createdAt,
        deletedByParentId: customers.deletedByParentId,
        billCount: sql<number>`(select count(*)::int from ${bills} where ${bills.customerId} = ${customers.id})`,
      })
      .from(customers)
      .innerJoin(markets, eq(customers.marketId, markets.id))
      .where(whereClause);

  const selectUnits = (whereClause: SQL | undefined) =>
    db
      .select({
        id: units.id,
        name: units.name,
        nameBn: units.nameBn,
        symbol: units.symbol,
        deletedAt: units.deletedAt,
        createdAt: units.createdAt,
        deletedByParentId: units.deletedByParentId,
        productCount: sql<number>`(select count(*)::int from ${products} where ${products.baseUnitId} = ${units.id})`,
      })
      .from(units)
      .where(whereClause);

  const marketFilters: SQL[] = [
    eq(markets.isSoftDeleted, true),
    ...buildTrashDatePredicates(marketSortCol, fromDate, toDate),
  ];
  const marketSearch = buildTokenSearchClause(q, [
    markets.name,
    markets.nameBn,
  ]);
  if (marketSearch) marketFilters.push(marketSearch);

  const customerFilters: SQL[] = [
    eq(customers.isSoftDeleted, true),
    ...buildTrashDatePredicates(customerSortCol, fromDate, toDate),
  ];
  const customerSearch = buildTokenSearchClause(q, [
    customers.name,
    customers.nameBn,
    customers.phone,
    customers.email,
    markets.name,
    markets.nameBn,
  ]);
  if (customerSearch) customerFilters.push(customerSearch);

  const billFilters: SQL[] = [
    eq(bills.isSoftDeleted, true),
    ...buildTrashDatePredicates(billSortCol, fromDate, toDate),
  ];
  const billSearch = buildTokenSearchClause(q, [
    bills.billNumber,
    bills.customerName,
    bills.customerNameBn,
    bills.customerPhone,
    bills.marketName,
    bills.marketNameBn,
    bills.notes,
  ]);
  if (billSearch) billFilters.push(billSearch);

  const unitFilters: SQL[] = [
    eq(units.isSoftDeleted, true),
    ...buildTrashDatePredicates(unitSortCol, fromDate, toDate),
  ];
  const unitSearch = buildTokenSearchClause(q, [
    units.name,
    units.nameBn,
    units.symbol,
  ]);
  if (unitSearch) unitFilters.push(unitSearch);

  const productFilters: SQL[] = [
    eq(products.isSoftDeleted, true),
    ...buildTrashDatePredicates(productSortCol, fromDate, toDate),
  ];
  const productSearch = buildTokenSearchClause(q, [
    products.name,
    products.nameBn,
    units.name,
    units.nameBn,
    units.symbol,
  ]);
  if (productSearch) productFilters.push(productSearch);

  const [marketRows, customerRows, billRows, unitRows, productRows, totalCountResult] =
    await Promise.all([
      selectMarkets(and(...marketFilters)),
      selectCustomers(and(...customerFilters)),
      db
        .select({
          id: bills.id,
          customerId: bills.customerId,
          marketId: bills.marketId,
          billNumber: bills.billNumber,
          billDate: bills.billDate,
          customerName: bills.customerName,
          customerNameBn: bills.customerNameBn,
          marketName: bills.marketName,
          marketNameBn: bills.marketNameBn,
          totalAmount: bills.totalAmount,
          deletedAt: bills.deletedAt,
          createdAt: bills.createdAt,
          deletedByParentId: bills.deletedByParentId,
        })
        .from(bills)
        .where(and(...billFilters)),
      selectUnits(and(...unitFilters)),
      db
        .select({
          id: products.id,
          baseUnitId: products.baseUnitId,
          name: products.name,
          nameBn: products.nameBn,
          defaultRate: products.defaultRate,
          baseUnitName: units.name,
          baseUnitNameBn: units.nameBn,
          baseUnitSymbol: units.symbol,
          deletedAt: products.deletedAt,
          createdAt: products.createdAt,
          deletedByParentId: products.deletedByParentId,
          billCount: sql<number>`(select count(distinct ${billItems.billId})::int from ${billItems} where ${billItems.productId} = ${products.id})`,
        })
        .from(products)
        .innerJoin(units, eq(products.baseUnitId, units.id))
        .where(and(...productFilters)),
      hasQueryOrDateFilter ? getTotalTrashCount() : Promise.resolve(null),
    ]);

  const countsByType: TrashCountsByType = {
    all:
      billRows.length +
      customerRows.length +
      productRows.length +
      unitRows.length +
      marketRows.length,
    bill: billRows.length,
    customer: customerRows.length,
    product: productRows.length,
    unit: unitRows.length,
    market: marketRows.length,
  };
  const totalCount = totalCountResult ?? countsByType.all;

  const includeType = (itemType: TrashItemType) =>
    type === "all" || type === itemType;

  const matchedCustomerById = new Map(customerRows.map((r) => [r.id, r]));
  const matchedMarketById = new Map(marketRows.map((r) => [r.id, r]));
  const matchedUnitById = new Map(unitRows.map((r) => [r.id, r]));

  const visibleBills = includeType("bill") ? billRows : [];
  const visibleProducts = includeType("product") ? productRows : [];

  const visibleCustomerMap = new Map(
    (includeType("customer") ? customerRows : []).map((r) => [r.id, r]),
  );
  const missingCustomerIds = new Set<string>();
  for (const bill of visibleBills) {
    if (visibleCustomerMap.has(bill.customerId)) continue;
    const cached = matchedCustomerById.get(bill.customerId);
    if (cached) {
      visibleCustomerMap.set(cached.id, cached);
    } else {
      missingCustomerIds.add(bill.customerId);
    }
  }
  if (missingCustomerIds.size > 0) {
    const extraCustomers = await selectCustomers(
      and(
        eq(customers.isSoftDeleted, true),
        inArray(customers.id, Array.from(missingCustomerIds)),
      ),
    );
    for (const c of extraCustomers) {
      visibleCustomerMap.set(c.id, c);
    }
  }
  const visibleCustomers = Array.from(visibleCustomerMap.values());

  const visibleMarketMap = new Map(
    (includeType("market") ? marketRows : []).map((r) => [r.id, r]),
  );
  const missingMarketIds = new Set<string>();
  for (const bill of visibleBills) {
    if (visibleMarketMap.has(bill.marketId)) continue;
    const cached = matchedMarketById.get(bill.marketId);
    if (cached) {
      visibleMarketMap.set(cached.id, cached);
    } else {
      missingMarketIds.add(bill.marketId);
    }
  }
  for (const cust of visibleCustomers) {
    if (visibleMarketMap.has(cust.marketId)) continue;
    const cached = matchedMarketById.get(cust.marketId);
    if (cached) {
      visibleMarketMap.set(cached.id, cached);
    } else {
      missingMarketIds.add(cust.marketId);
    }
  }
  if (missingMarketIds.size > 0) {
    const extraMarkets = await selectMarkets(
      and(
        eq(markets.isSoftDeleted, true),
        inArray(markets.id, Array.from(missingMarketIds)),
      ),
    );
    for (const m of extraMarkets) {
      visibleMarketMap.set(m.id, m);
    }
  }
  const visibleMarkets = Array.from(visibleMarketMap.values());

  const visibleUnitMap = new Map(
    (includeType("unit") ? unitRows : []).map((r) => [r.id, r]),
  );
  const missingUnitIds = new Set<string>();
  for (const prod of visibleProducts) {
    if (visibleUnitMap.has(prod.baseUnitId)) continue;
    const cached = matchedUnitById.get(prod.baseUnitId);
    if (cached) {
      visibleUnitMap.set(cached.id, cached);
    } else {
      missingUnitIds.add(prod.baseUnitId);
    }
  }
  if (missingUnitIds.size > 0) {
    const extraUnits = await selectUnits(
      and(
        eq(units.isSoftDeleted, true),
        inArray(units.id, Array.from(missingUnitIds)),
      ),
    );
    for (const u of extraUnits) {
      visibleUnitMap.set(u.id, u);
    }
  }
  const visibleUnits = Array.from(visibleUnitMap.values());

  const marketNodeMap = new Map<string, TrashTreeNode>();
  const customerNodeMap = new Map<string, TrashTreeNode>();
  const unitNodeMap = new Map<string, TrashTreeNode>();

  for (const row of visibleMarkets) {
    const dt = row.deletedAt ?? row.createdAt;
    marketNodeMap.set(row.id, {
      key: `market:${row.id}`,
      id: row.id,
      type: "market",
      title: getLocalizedName(row.name, row.nameBn, lang),
      subtitle: "",
      amountLabel: null,
      deletedAtIso: dt.toISOString(),
      deletedAtLabel: formatDate(dt, lang),
      parentKey: null,
      isCascadeDeleted: Boolean(row.deletedByParentId),
      cascadeChildCount: 0,
      totalDescendantCount: 0,
      dependencyCounts: {
        customers: Number(row.customerCount ?? 0),
        products: 0,
        bills: Number(row.billCount ?? 0),
      },
    });
  }

  for (const row of visibleCustomers) {
    const dt = row.deletedAt ?? row.createdAt;
    const market = getLocalizedName(row.marketName, row.marketNameBn, lang);
    const subtitleParts = [market, row.phone].filter(Boolean);
    const parentMarket = marketNodeMap.get(row.marketId);
    customerNodeMap.set(row.id, {
      key: `customer:${row.id}`,
      id: row.id,
      type: "customer",
      title: getLocalizedName(row.name, row.nameBn, lang),
      subtitle: subtitleParts.join(" · "),
      amountLabel: null,
      deletedAtIso: dt.toISOString(),
      deletedAtLabel: formatDate(dt, lang),
      parentKey: parentMarket ? parentMarket.key : null,
      isCascadeDeleted: Boolean(row.deletedByParentId),
      cascadeChildCount: 0,
      totalDescendantCount: 0,
      dependencyCounts: {
        customers: 0,
        products: 0,
        bills: Number(row.billCount ?? 0),
      },
    });
  }

  for (const row of visibleUnits) {
    const dt = row.deletedAt ?? row.createdAt;
    unitNodeMap.set(row.id, {
      key: `unit:${row.id}`,
      id: row.id,
      type: "unit",
      title: getLocalizedName(row.name, row.nameBn, lang),
      subtitle: row.symbol ?? "",
      amountLabel: null,
      deletedAtIso: dt.toISOString(),
      deletedAtLabel: formatDate(dt, lang),
      parentKey: null,
      isCascadeDeleted: Boolean(row.deletedByParentId),
      cascadeChildCount: 0,
      totalDescendantCount: 0,
      dependencyCounts: {
        customers: 0,
        products: Number(row.productCount ?? 0),
        bills: 0,
      },
    });
  }

  const rootNodes: TrashTreeNode[] = [];

  for (const node of marketNodeMap.values()) {
    rootNodes.push(node);
  }
  for (const row of visibleCustomers) {
    const node = customerNodeMap.get(row.id)!;
    const parentMarket = marketNodeMap.get(row.marketId);
    if (parentMarket) {
      parentMarket.children = [...(parentMarket.children ?? []), node];
    } else {
      rootNodes.push(node);
    }
  }

  for (const row of visibleBills) {
    const dt = row.deletedAt ?? row.createdAt;
    const customer = getLocalizedName(row.customerName, row.customerNameBn, lang);
    const market = getLocalizedName(row.marketName, row.marketNameBn, lang);
    const billDateLabel = formatDate(`${row.billDate}T00:00:00Z`, lang);
    const parentCustomer = customerNodeMap.get(row.customerId);
    const parentMarket = !parentCustomer
      ? marketNodeMap.get(row.marketId)
      : undefined;
    const parentNode = parentCustomer ?? parentMarket;

    const billNode: TrashTreeNode = {
      key: `bill:${row.id}`,
      id: row.id,
      type: "bill",
      title: row.billNumber,
      subtitle: `${customer} · ${market} · ${billDateLabel}`,
      amountLabel: formatInr(row.totalAmount),
      deletedAtIso: dt.toISOString(),
      deletedAtLabel: formatDate(dt, lang),
      parentKey: parentNode ? parentNode.key : null,
      isCascadeDeleted: Boolean(row.deletedByParentId),
      cascadeChildCount: 0,
      totalDescendantCount: 0,
      dependencyCounts: { customers: 0, products: 0, bills: 0 },
    };

    if (parentNode) {
      parentNode.children = [...(parentNode.children ?? []), billNode];
    } else {
      rootNodes.push(billNode);
    }
  }

  for (const node of unitNodeMap.values()) {
    rootNodes.push(node);
  }
  for (const row of visibleProducts) {
    const dt = row.deletedAt ?? row.createdAt;
    const unit = getLocalizedName(row.baseUnitName, row.baseUnitNameBn, lang);
    const parentUnit = unitNodeMap.get(row.baseUnitId);
    const productNode: TrashTreeNode = {
      key: `product:${row.id}`,
      id: row.id,
      type: "product",
      title: getLocalizedName(row.name, row.nameBn, lang),
      subtitle: `${unit}${row.baseUnitSymbol ? ` (${row.baseUnitSymbol})` : ""}`,
      amountLabel: formatInr(row.defaultRate),
      deletedAtIso: dt.toISOString(),
      deletedAtLabel: formatDate(dt, lang),
      parentKey: parentUnit ? parentUnit.key : null,
      isCascadeDeleted: Boolean(row.deletedByParentId),
      cascadeChildCount: 0,
      totalDescendantCount: 0,
      dependencyCounts: {
        customers: 0,
        products: 0,
        bills: Number(row.billCount ?? 0),
      },
    };

    if (parentUnit) {
      parentUnit.children = [...(parentUnit.children ?? []), productNode];
    } else {
      rootNodes.push(productNode);
    }
  }

  const sortNodes = (nodes: TrashTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.deletedAtIso !== b.deletedAtIso) {
        return a.deletedAtIso > b.deletedAtIso ? -1 : 1;
      }
      if (a.type !== b.type) {
        return a.type < b.type ? -1 : 1;
      }
      return a.id > b.id ? -1 : a.id < b.id ? 1 : 0;
    });
  };

  const finalizeNode = (node: TrashTreeNode): { total: number; cascade: number } => {
    if (!node.children || node.children.length === 0) {
      node.children = undefined;
      return { total: 0, cascade: 0 };
    }
    sortNodes(node.children);
    let total = 0;
    let cascade = 0;
    for (const child of node.children) {
      const childCounts = finalizeNode(child);
      total += 1 + childCounts.total;
      if (child.isCascadeDeleted) {
        cascade += 1 + childCounts.cascade;
      } else {
        cascade += childCounts.cascade;
      }
    }
    node.totalDescendantCount = total;
    node.cascadeChildCount = cascade;
    return { total, cascade };
  };

  for (const root of rootNodes) {
    finalizeNode(root);
  }
  sortNodes(rootNodes);

  return { rootNodes, countsByType, totalCount };
}
