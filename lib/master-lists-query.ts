import {
  and,
  asc,
  desc,
  eq,
  inArray,
  lt,
  or,
  sql,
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
  user,
} from "@/db/schema";
import { formatDate, type Language } from "@/lib/i18n";
import { UUID_REGEX } from "@/lib/loadsheet-data";
import {
  activeNameCursorSchema,
  buildActiveNameCursorClause,
  buildTokenSearchClause,
  decodeCursorPayload,
  encodeCursorPayload,
  INFINITE_PAGE_SIZE,
  type ListStatusFilter,
} from "@/lib/pagination";
import type {
  PackUnitRow,
  ProductWithPacks,
} from "@/components/product-pack-units-dialog";

export interface MarketOption {
  id: string;
  name: string;
  nameBn: string | null;
  isActive: boolean;
}

export interface CustomerRow {
  id: string;
  marketId: string;
  marketName: string;
  marketNameBn: string | null;
  marketIsActive: boolean;
  name: string;
  nameBn: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  isActive: boolean;
  isInUse: boolean;
  activeBillCount: number;
}

export interface UnitOption {
  id: string;
  name: string;
  nameBn: string | null;
  symbol: string | null;
  allowDecimal: boolean;
  isActive: boolean;
}

export interface ProductRow extends ProductWithPacks {
  baseUnitId: string;
  isActive: boolean;
  isInUse: boolean;
}

export interface MarketRow {
  id: string;
  name: string;
  nameBn: string | null;
  isActive: boolean;
  createdLabel: string;
  isInUse: boolean;
  activeCustomerCount: number;
  activeBillCount: number;
}

export interface UnitRow {
  id: string;
  name: string;
  nameBn: string | null;
  symbol: string | null;
  allowDecimal: boolean;
  isActive: boolean;
  productCount: number;
}

export interface DashboardUserRow {
  id: string;
  name: string;
  email: string;
  image: string | null;
  createdLabel: string;
}

export interface InfinitePageResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

function clampLimit(limit?: number): number {
  return Math.min(Math.max(1, limit ?? INFINITE_PAGE_SIZE), 100);
}

function sliceCursorPage<TRow>(
  rows: TRow[],
  limit: number,
  buildCursor: (lastRow: TRow) => unknown,
): { pageRows: TRow[]; nextCursor: string | null; hasMore: boolean } {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    pageRows,
    nextCursor: hasMore && last ? encodeCursorPayload(buildCursor(last)) : null,
    hasMore,
  };
}

export function parseMarketFilterParam(
  raw: string | string[] | undefined,
): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = val?.trim() ?? "";
  return trimmed && UUID_REGEX.test(trimmed) ? trimmed : "";
}

export async function getCustomerFilterMarkets(): Promise<MarketOption[]> {
  const rows = await db
    .select({
      id: markets.id,
      name: markets.name,
      nameBn: markets.nameBn,
      isActive: markets.isActive,
    })
    .from(markets)
    .where(eq(markets.isSoftDeleted, false))
    .orderBy(desc(markets.isActive), asc(markets.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    isActive: row.isActive,
  }));
}

export async function queryCustomersPage(input: {
  q: string;
  status: ListStatusFilter;
  marketId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<CustomerRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, activeNameCursorSchema);

  const filters: SQL[] = [
    eq(customers.isSoftDeleted, false),
    eq(markets.isSoftDeleted, false),
  ];
  const searchClause = buildTokenSearchClause(input.q, [
    customers.name,
    customers.nameBn,
    customers.phone,
    customers.email,
    markets.name,
    markets.nameBn,
  ]);
  if (searchClause) filters.push(searchClause);
  if (input.status === "active") {
    filters.push(eq(customers.isActive, true));
  } else if (input.status === "archived") {
    filters.push(eq(customers.isActive, false));
  }
  if (input.marketId) {
    filters.push(eq(customers.marketId, input.marketId));
  }
  const cursorClause = buildActiveNameCursorClause(
    customers.isActive,
    customers.name,
    customers.id,
    parsedCursor,
  );
  if (cursorClause) filters.push(cursorClause);

  const rows = await db
    .select({
      id: customers.id,
      marketId: customers.marketId,
      marketName: markets.name,
      marketNameBn: markets.nameBn,
      marketIsActive: markets.isActive,
      name: customers.name,
      nameBn: customers.nameBn,
      phone: customers.phone,
      email: customers.email,
      address: customers.address,
      isActive: customers.isActive,
      activeBillCount: sql<number>`(select count(*)::int from ${bills} where ${bills.customerId} = ${customers.id} and ${bills.isSoftDeleted} = false)`,
    })
    .from(customers)
    .innerJoin(markets, eq(customers.marketId, markets.id))
    .where(and(...filters))
    .orderBy(desc(customers.isActive), asc(customers.name), asc(customers.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      isActive: last.isActive,
      name: last.name,
      id: last.id,
    }),
  );

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      marketId: row.marketId,
      marketName: row.marketName,
      marketNameBn: row.marketNameBn ?? null,
      marketIsActive: row.marketIsActive,
      name: row.name,
      nameBn: row.nameBn ?? null,
      phone: row.phone ?? null,
      email: row.email ?? null,
      address: row.address ?? null,
      isActive: row.isActive,
      isInUse: Number(row.activeBillCount ?? 0) > 0,
      activeBillCount: Number(row.activeBillCount ?? 0),
    })),
    nextCursor,
    hasMore,
  };
}

export async function getProductFormUnits(): Promise<UnitOption[]> {
  const rows = await db
    .select({
      id: units.id,
      name: units.name,
      nameBn: units.nameBn,
      symbol: units.symbol,
      allowDecimal: units.allowDecimal,
      isActive: units.isActive,
    })
    .from(units)
    .where(eq(units.isSoftDeleted, false))
    .orderBy(desc(units.isActive), asc(units.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    symbol: row.symbol ?? null,
    allowDecimal: row.allowDecimal,
    isActive: row.isActive,
  }));
}

export async function queryProductsPage(input: {
  q: string;
  status: ListStatusFilter;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<ProductRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, activeNameCursorSchema);

  const filters: SQL[] = [
    eq(products.isSoftDeleted, false),
    eq(units.isSoftDeleted, false),
  ];
  const searchClause = buildTokenSearchClause(input.q, [
    products.name,
    products.nameBn,
    units.name,
    units.nameBn,
    units.symbol,
  ]);
  if (searchClause) filters.push(searchClause);
  if (input.status === "active") {
    filters.push(eq(products.isActive, true));
  } else if (input.status === "archived") {
    filters.push(eq(products.isActive, false));
  }
  const cursorClause = buildActiveNameCursorClause(
    products.isActive,
    products.name,
    products.id,
    parsedCursor,
  );
  if (cursorClause) filters.push(cursorClause);

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      nameBn: products.nameBn,
      baseUnitId: products.baseUnitId,
      baseUnitName: units.name,
      baseUnitNameBn: units.nameBn,
      baseUnitSymbol: units.symbol,
      baseUnitAllowDecimal: units.allowDecimal,
      defaultRate: products.defaultRate,
      isActive: products.isActive,
      inUse: sql<boolean>`exists(select 1 from ${billItems} where ${billItems.productId} = ${products.id})`,
    })
    .from(products)
    .innerJoin(units, eq(products.baseUnitId, units.id))
    .where(and(...filters))
    .orderBy(desc(products.isActive), asc(products.name), asc(products.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      isActive: last.isActive,
      name: last.name,
      id: last.id,
    }),
  );

  const productIds = pageRows.map((row) => row.id);
  const packRows =
    productIds.length > 0
      ? await db
          .select({
            id: productPackUnits.id,
            productId: productPackUnits.productId,
            name: productPackUnits.name,
            nameBn: productPackUnits.nameBn,
            quantityInBase: productPackUnits.quantityInBase,
            rate: productPackUnits.rate,
            isActive: productPackUnits.isActive,
            inUse: sql<boolean>`exists(select 1 from ${billItems} where ${billItems.packUnitId} = ${productPackUnits.id})`,
          })
          .from(productPackUnits)
          .where(inArray(productPackUnits.productId, productIds))
          .orderBy(desc(productPackUnits.isActive), asc(productPackUnits.name))
      : [];

  const packsByProduct = new Map<string, PackUnitRow[]>();
  for (const pack of packRows) {
    const list = packsByProduct.get(pack.productId) ?? [];
    list.push({
      id: pack.id,
      productId: pack.productId,
      name: pack.name,
      nameBn: pack.nameBn ?? null,
      quantityInBase: pack.quantityInBase,
      rate: pack.rate,
      isActive: pack.isActive,
      isInUse: Boolean(pack.inUse),
    });
    packsByProduct.set(pack.productId, list);
  }

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      baseUnitId: row.baseUnitId,
      baseUnitName: row.baseUnitName,
      baseUnitNameBn: row.baseUnitNameBn ?? null,
      baseUnitSymbol: row.baseUnitSymbol ?? null,
      baseUnitAllowDecimal: row.baseUnitAllowDecimal,
      defaultRate: row.defaultRate,
      isActive: row.isActive,
      isInUse: Boolean(row.inUse),
      packUnits: packsByProduct.get(row.id) ?? [],
    })),
    nextCursor,
    hasMore,
  };
}

export async function queryMarketsPage(input: {
  q: string;
  status: ListStatusFilter;
  cursor?: string | null;
  limit?: number;
  lang: Language;
}): Promise<InfinitePageResult<MarketRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, activeNameCursorSchema);

  const filters: SQL[] = [eq(markets.isSoftDeleted, false)];
  const searchClause = buildTokenSearchClause(input.q, [
    markets.name,
    markets.nameBn,
  ]);
  if (searchClause) filters.push(searchClause);
  if (input.status === "active") {
    filters.push(eq(markets.isActive, true));
  } else if (input.status === "archived") {
    filters.push(eq(markets.isActive, false));
  }
  const cursorClause = buildActiveNameCursorClause(
    markets.isActive,
    markets.name,
    markets.id,
    parsedCursor,
  );
  if (cursorClause) filters.push(cursorClause);

  const rows = await db
    .select({
      id: markets.id,
      name: markets.name,
      nameBn: markets.nameBn,
      isActive: markets.isActive,
      createdAt: markets.createdAt,
      activeCustomerCount: sql<number>`(select count(*)::int from ${customers} where ${customers.marketId} = ${markets.id} and ${customers.isSoftDeleted} = false)`,
      activeBillCount: sql<number>`(select count(*)::int from ${bills} where ${bills.marketId} = ${markets.id} and ${bills.isSoftDeleted} = false)`,
    })
    .from(markets)
    .where(and(...filters))
    .orderBy(desc(markets.isActive), asc(markets.name), asc(markets.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      isActive: last.isActive,
      name: last.name,
      id: last.id,
    }),
  );

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      isActive: row.isActive,
      createdLabel: formatDate(row.createdAt, input.lang),
      isInUse:
        Number(row.activeCustomerCount ?? 0) > 0 ||
        Number(row.activeBillCount ?? 0) > 0,
      activeCustomerCount: Number(row.activeCustomerCount ?? 0),
      activeBillCount: Number(row.activeBillCount ?? 0),
    })),
    nextCursor,
    hasMore,
  };
}

export async function queryUnitsPage(input: {
  q: string;
  status: ListStatusFilter;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<UnitRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, activeNameCursorSchema);

  const filters: SQL[] = [eq(units.isSoftDeleted, false)];
  const searchClause = buildTokenSearchClause(input.q, [
    units.name,
    units.nameBn,
    units.symbol,
  ]);
  if (searchClause) filters.push(searchClause);
  if (input.status === "active") {
    filters.push(eq(units.isActive, true));
  } else if (input.status === "archived") {
    filters.push(eq(units.isActive, false));
  }
  const cursorClause = buildActiveNameCursorClause(
    units.isActive,
    units.name,
    units.id,
    parsedCursor,
  );
  if (cursorClause) filters.push(cursorClause);

  const rows = await db
    .select({
      id: units.id,
      name: units.name,
      symbol: units.symbol,
      nameBn: units.nameBn,
      allowDecimal: units.allowDecimal,
      isActive: units.isActive,
      productCount: sql<number>`(select count(*)::int from ${products} where ${products.baseUnitId} = ${units.id} and ${products.isSoftDeleted} = false)`,
    })
    .from(units)
    .where(and(...filters))
    .orderBy(desc(units.isActive), asc(units.name), asc(units.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      isActive: last.isActive,
      name: last.name,
      id: last.id,
    }),
  );

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      symbol: row.symbol ?? null,
      nameBn: row.nameBn ?? null,
      allowDecimal: row.allowDecimal,
      isActive: row.isActive,
      productCount: Number(row.productCount ?? 0),
    })),
    nextCursor,
    hasMore,
  };
}

const userCursorSchema = z.object({
  createdAt: z.string().min(1),
  id: z.string().min(1),
});

export async function queryUsersPage(input: {
  q: string;
  cursor?: string | null;
  limit?: number;
  lang: Language;
}): Promise<InfinitePageResult<DashboardUserRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, userCursorSchema);

  const filters: SQL[] = [];
  const searchClause = buildTokenSearchClause(input.q, [user.name, user.email]);
  if (searchClause) filters.push(searchClause);

  if (parsedCursor) {
    const cursorClause = or(
      sql`${user.createdAt} < ${parsedCursor.createdAt}::timestamp`,
      and(
        sql`${user.createdAt} = ${parsedCursor.createdAt}::timestamp`,
        lt(user.id, parsedCursor.id),
      ),
    );
    if (cursorClause) filters.push(cursorClause);
  }

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      createdAt: user.createdAt,
      createdAtText: sql<string>`${user.createdAt}::text`,
    })
    .from(user)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(user.createdAt), desc(user.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      createdAt: last.createdAtText,
      id: last.id,
    }),
  );

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      image: row.image ?? null,
      createdLabel: formatDate(row.createdAt, input.lang),
    })),
    nextCursor,
    hasMore,
  };
}
