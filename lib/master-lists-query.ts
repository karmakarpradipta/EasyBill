import { cacheLife, cacheTag } from "next/cache";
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
  customers,
  markets,
  productPackUnits,
  products,
  units,
  user,
} from "@/db/schema";
import { formatTimestamp, type Language } from "@/lib/i18n";
import {
  nameCursorSchema,
  buildNameCursorClause,
  buildTokenSearchClause,
  decodeCursorPayload,
  encodeCursorPayload,
  INFINITE_PAGE_SIZE,
  isValidPgTimestamp,
  UUID_REGEX,
} from "@/lib/pagination";
import type {
  PackUnitRow,
  ProductWithPacks,
} from "@/components/product-pack-units-dialog";

export interface MarketOption {
  id: string;
  name: string;
  nameBn: string | null;
}

export interface CustomerRow {
  id: string;
  marketId: string;
  marketName: string;
  marketNameBn: string | null;
  name: string;
  nameBn: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  addressBn: string | null;
  isInUse: boolean;
  activeBillCount: number;
}

export interface UnitOption {
  id: string;
  name: string;
  nameBn: string | null;
  symbol: string | null;
  allowDecimal: boolean;
}

export interface ProductRow extends ProductWithPacks {
  baseUnitId: string;
  isInUse: boolean;
}

export interface ProductRateRow {
  id: string;
  name: string;
  nameBn: string | null;
  baseUnitName: string;
  baseUnitNameBn: string | null;
  baseUnitSymbol: string | null;
  defaultRate: string;
  packUnits: PackUnitRow[];
}

export interface ProductDetail extends ProductRow {
  billCount: number;
  createdLabel: string;
  updatedLabel: string;
}

export interface MarketRow {
  id: string;
  name: string;
  nameBn: string | null;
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

export async function queryCustomersPage(input: {
  q: string;
  marketId: string;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<CustomerRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, nameCursorSchema);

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
  if (input.marketId) {
    filters.push(eq(customers.marketId, input.marketId));
  }
  const cursorClause = buildNameCursorClause(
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
      name: customers.name,
      nameBn: customers.nameBn,
      phone: customers.phone,
      email: customers.email,
      address: customers.address,
      addressBn: customers.addressBn,
      activeBillCount: sql<number>`(select count(*)::int from "bills" b where b."customer_id" = "customers"."id" and b."is_soft_deleted" = false)`,
    })
    .from(customers)
    .innerJoin(markets, eq(customers.marketId, markets.id))
    .where(and(...filters))
    .orderBy(asc(customers.name), asc(customers.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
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
      name: row.name,
      nameBn: row.nameBn ?? null,
      phone: row.phone ?? null,
      email: row.email ?? null,
      address: row.address ?? null,
      addressBn: row.addressBn ?? null,
      isInUse: Number(row.activeBillCount ?? 0) > 0,
      activeBillCount: Number(row.activeBillCount ?? 0),
    })),
    nextCursor,
    hasMore,
  };
}

export async function getProductFormUnits(): Promise<UnitOption[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("units");

  const rows = await db
    .select({
      id: units.id,
      name: units.name,
      nameBn: units.nameBn,
      symbol: units.symbol,
      allowDecimal: units.allowDecimal,
    })
    .from(units)
    .where(eq(units.isSoftDeleted, false))
    .orderBy(asc(units.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    symbol: row.symbol ?? null,
    allowDecimal: row.allowDecimal,
  }));
}

export async function queryProductsPage(input: {
  q: string;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<ProductRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, nameCursorSchema);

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
  const cursorClause = buildNameCursorClause(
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
    })
    .from(products)
    .innerJoin(units, eq(products.baseUnitId, units.id))
    .where(and(...filters))
    .orderBy(asc(products.name), asc(products.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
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
          })
          .from(productPackUnits)
          .where(
            and(
              inArray(productPackUnits.productId, productIds),
              eq(productPackUnits.isSoftDeleted, false),
            ),
          )
          .orderBy(asc(productPackUnits.name))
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
      isInUse: false,
      packUnits: packsByProduct.get(row.id) ?? [],
    })),
    nextCursor,
    hasMore,
  };
}

export async function queryProductRatesPage(input: {
  q: string;
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<ProductRateRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, nameCursorSchema);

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
  const cursorClause = buildNameCursorClause(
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
      baseUnitName: units.name,
      baseUnitNameBn: units.nameBn,
      baseUnitSymbol: units.symbol,
      defaultRate: products.defaultRate,
    })
    .from(products)
    .innerJoin(units, eq(products.baseUnitId, units.id))
    .where(and(...filters))
    .orderBy(asc(products.name), asc(products.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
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
          })
          .from(productPackUnits)
          .where(
            and(
              inArray(productPackUnits.productId, productIds),
              eq(productPackUnits.isSoftDeleted, false),
            ),
          )
          .orderBy(asc(productPackUnits.name))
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
    });
    packsByProduct.set(pack.productId, list);
  }

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      baseUnitName: row.baseUnitName,
      baseUnitNameBn: row.baseUnitNameBn ?? null,
      baseUnitSymbol: row.baseUnitSymbol ?? null,
      defaultRate: row.defaultRate,
      packUnits: packsByProduct.get(row.id) ?? [],
    })),
    nextCursor,
    hasMore,
  };
}

/**
 * Fetches full product metadata, base unit settings, bill usage count, and all
 * configured pack units for `/dashboard/products/[id]`.
 */
export async function getProductDetail(
  id: string,
  lang: Language,
): Promise<ProductDetail | null> {
  if (!UUID_REGEX.test(id)) return null;

  const [productRows, packRows] = await Promise.all([
    db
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
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
        billCount: sql<number>`(
          select count(distinct bi."bill_id")::int
          from "bill_items" bi
          inner join "bills" b on bi."bill_id" = b."id"
          where bi."product_id" = "products"."id"
            and b."is_soft_deleted" = false
        )`,
      })
      .from(products)
      .innerJoin(units, eq(products.baseUnitId, units.id))
      .where(
        and(
          eq(products.id, id),
          eq(products.isSoftDeleted, false),
          eq(units.isSoftDeleted, false),
        ),
      )
      .limit(1),
    db
      .select({
        id: productPackUnits.id,
        productId: productPackUnits.productId,
        name: productPackUnits.name,
        nameBn: productPackUnits.nameBn,
        quantityInBase: productPackUnits.quantityInBase,
        rate: productPackUnits.rate,
      })
      .from(productPackUnits)
      .where(
        and(
          eq(productPackUnits.productId, id),
          eq(productPackUnits.isSoftDeleted, false),
        ),
      )
      .orderBy(asc(productPackUnits.name)),
  ]);

  const row = productRows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    baseUnitId: row.baseUnitId,
    baseUnitName: row.baseUnitName,
    baseUnitNameBn: row.baseUnitNameBn ?? null,
    baseUnitSymbol: row.baseUnitSymbol ?? null,
    baseUnitAllowDecimal: row.baseUnitAllowDecimal,
    defaultRate: row.defaultRate,
    isInUse: row.billCount > 0,
    billCount: Number(row.billCount ?? 0),
    createdLabel: formatTimestamp(row.createdAt, lang),
    updatedLabel: formatTimestamp(row.updatedAt, lang),
    packUnits: packRows.map((pack) => ({
      id: pack.id,
      productId: pack.productId,
      name: pack.name,
      nameBn: pack.nameBn ?? null,
      quantityInBase: pack.quantityInBase,
      rate: pack.rate,
    })),
  };
}

export async function queryMarketsPage(input: {
  q: string;
  cursor?: string | null;
  limit?: number;
  lang: Language;
}): Promise<InfinitePageResult<MarketRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, nameCursorSchema);

  const filters: SQL[] = [eq(markets.isSoftDeleted, false)];
  const searchClause = buildTokenSearchClause(input.q, [
    markets.name,
    markets.nameBn,
  ]);
  if (searchClause) filters.push(searchClause);
  const cursorClause = buildNameCursorClause(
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
      createdAt: markets.createdAt,
      activeCustomerCount: sql<number>`(select count(*)::int from "customers" c where c."market_id" = "markets"."id" and c."is_soft_deleted" = false)`,
      activeBillCount: sql<number>`(select count(*)::int from "bills" b where b."market_id" = "markets"."id" and b."is_soft_deleted" = false)`,
    })
    .from(markets)
    .where(and(...filters))
    .orderBy(asc(markets.name), asc(markets.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
      name: last.name,
      id: last.id,
    }),
  );

  return {
    items: pageRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      createdLabel: formatTimestamp(row.createdAt, input.lang),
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
  cursor?: string | null;
  limit?: number;
}): Promise<InfinitePageResult<UnitRow>> {
  const limit = clampLimit(input.limit);
  const parsedCursor = decodeCursorPayload(input.cursor, nameCursorSchema);

  const filters: SQL[] = [eq(units.isSoftDeleted, false)];
  const searchClause = buildTokenSearchClause(input.q, [
    units.name,
    units.nameBn,
    units.symbol,
  ]);
  if (searchClause) filters.push(searchClause);
  const cursorClause = buildNameCursorClause(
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
      productCount: sql<number>`(select count(*)::int from "products" p where p."base_unit_id" = "units"."id" and p."is_soft_deleted" = false)`,
    })
    .from(units)
    .where(and(...filters))
    .orderBy(asc(units.name), asc(units.id))
    .limit(limit + 1);

  const { pageRows, nextCursor, hasMore } = sliceCursorPage(
    rows,
    limit,
    (last) => ({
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
      productCount: Number(row.productCount ?? 0),
    })),
    nextCursor,
    hasMore,
  };
}

const userCursorSchema = z.object({
  createdAt: z
    .string()
    .min(1)
    .refine((v) => isValidPgTimestamp(v), "Invalid timestamp"),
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
      createdLabel: formatTimestamp(row.createdAt, input.lang),
    })),
    nextCursor,
    hasMore,
  };
}
