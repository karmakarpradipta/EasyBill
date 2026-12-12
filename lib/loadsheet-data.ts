import {
  and,
  asc,
  desc,
  eq,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db/drizzle";
import {
  billItems,
  bills,
  markets,
  productPackUnits,
  products,
  units,
} from "@/db/schema";
import {
  getOrCreateBusinessProfile,
  type BusinessProfileData,
} from "@/lib/business-profile";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface LoadsheetMarketOption {
  id: string;
  name: string;
  nameBn: string | null;
  isActive: boolean;
}

export interface LoadsheetPackOption {
  name: string;
  nameBn: string | null;
  quantityInBase: string;
}

export interface LoadsheetItemRow {
  productId: string;
  productName: string;
  productNameBn: string | null;
  baseUnitSymbol: string | null;
  baseUnitName: string;
  baseUnitNameBn: string | null;
  totalBaseQty: string;
  packUnits: LoadsheetPackOption[];
  totalAmount: string;
  billCount: number;
}

export interface LoadsheetData {
  profile: BusinessProfileData;
  selectedBillIds: string[];
  selectedBillNumbers: string[];
  selectedDates: string[];
  selectedMarketId: string;
  selectedMarkets: LoadsheetMarketOption[];
  markets: LoadsheetMarketOption[];
  rows: LoadsheetItemRow[];
  activeBillsCount: number;
  totalBillAmount: string;
}

function parseSelectedDates(input: {
  dates?: string[] | string | null;
  date?: string | null;
}): string[] {
  if (input.dates !== undefined && input.dates !== null) {
    const rawList = Array.isArray(input.dates)
      ? input.dates
      : input.dates.split(",");
    const valid = rawList
      .map((item) => item.trim())
      .filter((item) => ISO_DATE_REGEX.test(item));
    return Array.from(new Set(valid)).sort();
  }

  const rawLegacy = (input.date ?? "").trim();
  if (ISO_DATE_REGEX.test(rawLegacy)) {
    return [rawLegacy];
  }

  return [];
}

export function parseBillIds(input?: string[] | string | null): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(",");
  const valid = rawList
    .map((item) => item.trim())
    .filter((item) => UUID_REGEX.test(item));
  return Array.from(new Set(valid));
}

/**
 * Fetches aggregated per-product delivery loadsheet rows, active pack definitions
 * (for localized largest-pack-first breakdown), active bills count, total value,
 * business profile, and market metadata for selected bill IDs (or date/market filters).
 */
export async function getLoadsheetData(input: {
  billIds?: string[] | string | null;
  dates?: string[] | string | null;
  date?: string | null;
  marketId?: string | null;
}): Promise<LoadsheetData> {
  const requestedBillIds = parseBillIds(input.billIds);
  const hasBillIdsInput =
    input.billIds !== undefined && input.billIds !== null;
  const parsedDates = parseSelectedDates(input);
  const rawMarket = (input.marketId ?? "").trim();
  const selectedMarketId = UUID_REGEX.test(rawMarket) ? rawMarket : "";

  const [profile, marketRows] = await Promise.all([
    getOrCreateBusinessProfile(),
    db
      .select({
        id: markets.id,
        name: markets.name,
        nameBn: markets.nameBn,
        isActive: markets.isActive,
      })
      .from(markets)
      .where(eq(markets.isSoftDeleted, false))
      .orderBy(desc(markets.isActive), asc(markets.name)),
  ]);

  const mappedMarkets: LoadsheetMarketOption[] = marketRows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    isActive: row.isActive,
  }));

  const emptyResult = (): LoadsheetData => ({
    profile,
    selectedBillIds: [],
    selectedBillNumbers: [],
    selectedDates: parsedDates,
    selectedMarketId,
    selectedMarkets: [],
    markets: mappedMarkets,
    rows: [],
    activeBillsCount: 0,
    totalBillAmount: "0.00",
  });

  if (hasBillIdsInput && requestedBillIds.length === 0) {
    return emptyResult();
  }
  if (!hasBillIdsInput && parsedDates.length === 0) {
    return emptyResult();
  }

  const billFilters: SQL[] = [eq(bills.isSoftDeleted, false)];
  if (requestedBillIds.length > 0) {
    billFilters.push(inArray(bills.id, requestedBillIds));
  } else {
    billFilters.push(inArray(bills.billDate, parsedDates));
    if (selectedMarketId) {
      billFilters.push(eq(bills.marketId, selectedMarketId));
    }
  }
  const billWhereClause = and(...billFilters);

  const [matchedBillRows, summaryRows, groupedRows] = await Promise.all([
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        billDate: bills.billDate,
        marketId: bills.marketId,
      })
      .from(bills)
      .where(billWhereClause)
      .orderBy(desc(bills.billDate), asc(bills.billNumber)),
    db
      .select({
        activeBillsCount: sql<number>`count(*)::int`,
        totalBillAmount: sql<string>`coalesce(sum(${bills.totalAmount}), 0)::text`,
      })
      .from(bills)
      .where(billWhereClause),
    db
      .select({
        productId: sql<string>`coalesce(${billItems.productId}::text, 'deleted:' || ${billItems.productName} || ':' || coalesce(${billItems.baseUnitName}, ${billItems.unitName}))`,
        rawProductId: billItems.productId,
        productName: sql<string>`coalesce(${products.name}, ${billItems.productName})`,
        productNameBn: sql<string | null>`coalesce(${products.nameBn}, ${billItems.productNameBn})`,
        baseUnitName: sql<string>`coalesce(${units.name}, ${billItems.baseUnitName}, ${billItems.unitName})`,
        baseUnitNameBn: sql<string | null>`coalesce(${units.nameBn}, ${billItems.baseUnitNameBn}, ${billItems.unitNameBn})`,
        baseUnitSymbol: sql<string | null>`coalesce(${units.symbol}, ${billItems.baseUnitSymbol})`,
        totalBaseQty: sql<string>`sum(${billItems.quantity} * ${billItems.conversionFactorSnapshot})::text`,
        totalAmount: sql<string>`sum(${billItems.amount})::text`,
        billCount: sql<number>`count(distinct ${billItems.billId})::int`,
      })
      .from(billItems)
      .innerJoin(bills, eq(billItems.billId, bills.id))
      .leftJoin(products, eq(billItems.productId, products.id))
      .leftJoin(units, eq(products.baseUnitId, units.id))
      .where(billWhereClause)
      .groupBy(
        billItems.productId,
        billItems.productName,
        billItems.productNameBn,
        billItems.unitName,
        billItems.unitNameBn,
        billItems.baseUnitName,
        billItems.baseUnitNameBn,
        billItems.baseUnitSymbol,
        products.name,
        products.nameBn,
        units.name,
        units.nameBn,
        units.symbol,
      )
      .orderBy(asc(sql`coalesce(${products.name}, ${billItems.productName})`))
  ]);

  const productIds = Array.from(
    new Set(
      groupedRows
        .map((row) => row.rawProductId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const activePackRows =
    productIds.length > 0
      ? await db
          .select({
            productId: productPackUnits.productId,
            name: productPackUnits.name,
            nameBn: productPackUnits.nameBn,
            quantityInBase: productPackUnits.quantityInBase,
          })
          .from(productPackUnits)
          .where(
            and(
              inArray(productPackUnits.productId, productIds),
              eq(productPackUnits.isActive, true),
            ),
          )
      : [];

  const packsByProduct = new Map<string, LoadsheetPackOption[]>();
  for (const pack of activePackRows) {
    const existing = packsByProduct.get(pack.productId) ?? [];
    existing.push({
      name: pack.name,
      nameBn: pack.nameBn ?? null,
      quantityInBase: pack.quantityInBase,
    });
    packsByProduct.set(pack.productId, existing);
  }

  const derivedDates =
    requestedBillIds.length > 0
      ? Array.from(new Set(matchedBillRows.map((b) => b.billDate))).sort()
      : parsedDates;

  const marketById = new Map(mappedMarkets.map((m) => [m.id, m]));
  const distinctMarketIds = Array.from(
    new Set(matchedBillRows.map((b) => b.marketId)),
  );
  const selectedMarkets = distinctMarketIds
    .map((id) => marketById.get(id))
    .filter((m): m is LoadsheetMarketOption => Boolean(m));

  const summary = summaryRows[0];

  return {
    profile,
    selectedBillIds: matchedBillRows.map((b) => b.id),
    selectedBillNumbers: matchedBillRows.map((b) => b.billNumber),
    selectedDates: derivedDates,
    selectedMarketId:
      selectedMarketId ||
      (selectedMarkets.length === 1 ? selectedMarkets[0].id : ""),
    selectedMarkets,
    markets: mappedMarkets,
    rows: groupedRows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      productNameBn: row.productNameBn ?? null,
      baseUnitSymbol: row.baseUnitSymbol ?? null,
      baseUnitName: row.baseUnitName,
      baseUnitNameBn: row.baseUnitNameBn ?? null,
      totalBaseQty: row.totalBaseQty,
      packUnits: row.rawProductId
        ? (packsByProduct.get(row.rawProductId) ?? [])
        : [],
      totalAmount: row.totalAmount,
      billCount: Number(row.billCount ?? 0),
    })),
    activeBillsCount: Number(summary?.activeBillsCount ?? 0),
    totalBillAmount: summary?.totalBillAmount ?? "0.00",
  };
}
