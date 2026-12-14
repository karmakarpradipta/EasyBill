import Decimal from "decimal.js";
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
  productPackUnits,
  products,
  units,
} from "@/db/schema";
import {
  getBusinessProfileSummary,
  type BusinessProfileData,
} from "@/lib/business-profile";
import { getBillFilterMarkets } from "@/lib/bills-query";
import {
  isValidCalendarDate,
  ISO_DATE_REGEX,
  UUID_REGEX,
} from "@/lib/pagination";
export { ISO_DATE_REGEX, UUID_REGEX } from "@/lib/pagination";

export interface LoadsheetMarketOption {
  id: string;
  name: string;
  nameBn: string | null;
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
      .filter((item) => ISO_DATE_REGEX.test(item) && isValidCalendarDate(item));
    return Array.from(new Set(valid)).sort();
  }

  const rawLegacy = (input.date ?? "").trim();
  if (ISO_DATE_REGEX.test(rawLegacy) && isValidCalendarDate(rawLegacy)) {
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
  return Array.from(new Set(valid)).slice(0, 100);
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

  const emptyInput =
    (hasBillIdsInput && requestedBillIds.length === 0) ||
    (!hasBillIdsInput && parsedDates.length === 0);

  if (emptyInput) {
    const [profile, marketRows] = await Promise.all([
      getBusinessProfileSummary(),
      getBillFilterMarkets(),
    ]);

    return {
      profile,
      selectedBillIds: [],
      selectedBillNumbers: [],
      selectedDates: parsedDates,
      selectedMarketId,
      selectedMarkets: [],
      markets: marketRows,
      rows: [],
      activeBillsCount: 0,
      totalBillAmount: "0.00",
    };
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
  const groupKeyExpr = sql<string>`coalesce(${billItems.productId}::text, 'deleted:' || ${billItems.productName} || ':' || coalesce(${billItems.baseUnitName}, ${billItems.unitName}))`;

  const [profile, mappedMarkets, matchedBillRows, groupedRows] =
    await Promise.all([
      getBusinessProfileSummary(),
      getBillFilterMarkets(),
      db
        .select({
          id: bills.id,
          billNumber: bills.billNumber,
          billDate: bills.billDate,
          marketId: bills.marketId,
          totalAmount: bills.totalAmount,
        })
        .from(bills)
        .where(billWhereClause)
        .orderBy(desc(bills.billDate), asc(bills.billNumber)),
      db
        .select({
          productId: groupKeyExpr,
          rawProductId: billItems.productId,
          productName: sql<string>`coalesce(${products.name}, max(${billItems.productName}))`,
          productNameBn: sql<string | null>`coalesce(${products.nameBn}, max(${billItems.productNameBn}))`,
          baseUnitName: sql<string>`coalesce(${units.name}, max(coalesce(${billItems.baseUnitName}, ${billItems.unitName})))`,
          baseUnitNameBn: sql<string | null>`coalesce(${units.nameBn}, max(coalesce(${billItems.baseUnitNameBn}, ${billItems.unitNameBn})))`,
          baseUnitSymbol: sql<string | null>`coalesce(${units.symbol}, max(${billItems.baseUnitSymbol}))`,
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
          groupKeyExpr,
          billItems.productId,
          products.name,
          products.nameBn,
          units.name,
          units.nameBn,
          units.symbol,
        )
        .orderBy(
          asc(sql`coalesce(${products.name}, max(${billItems.productName}))`),
        ),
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
              eq(productPackUnits.isSoftDeleted, false),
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

  const totalBillAmount = matchedBillRows
    .reduce((acc, row) => acc.plus(row.totalAmount || "0"), new Decimal(0))
    .toFixed(2);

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
    activeBillsCount: matchedBillRows.length,
    totalBillAmount,
  };
}
