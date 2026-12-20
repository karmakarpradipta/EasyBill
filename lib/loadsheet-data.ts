import Decimal from "decimal.js";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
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

const MAX_LOADSHEET_BILLS = 100;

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
  selectedDate: string;
  selectedMarketId: string;
  selectedMarkets: LoadsheetMarketOption[];
  markets: LoadsheetMarketOption[];
  rows: LoadsheetItemRow[];
  activeBillsCount: number;
  totalBillAmount: string;
  mixedDatesError: boolean;
  truncated: boolean;
  invalidSelection: boolean;
}

function parseSingleDate(raw?: string | string[] | null): string {
  const value = (Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "")).trim();
  if (ISO_DATE_REGEX.test(value) && isValidCalendarDate(value)) {
    return value;
  }
  return "";
}

export function parseBillIdsWithMeta(input?: string[] | string | null): {
  ids: string[];
  truncated: boolean;
  hadInvalid: boolean;
} {
  if (!input) return { ids: [], truncated: false, hadInvalid: false };
  const rawList = Array.isArray(input) ? input : [input];
  const tokens = rawList
    .flatMap((entry) => entry.split(","))
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const valid = Array.from(
    new Set(tokens.filter((item) => UUID_REGEX.test(item))),
  );
  const hadInvalid = valid.length < new Set(tokens).size;
  const truncated = valid.length > MAX_LOADSHEET_BILLS;
  return {
    ids: valid.slice(0, MAX_LOADSHEET_BILLS),
    truncated,
    hadInvalid,
  };
}

export function parseBillIds(input?: string[] | string | null): string[] {
  return parseBillIdsWithMeta(input).ids;
}

/**
 * Fetches aggregated per-product delivery loadsheet rows, active pack definitions
 * (for localized largest-pack-first breakdown), active bills count, total value,
 * business profile, and market metadata for a SINGLE specific delivery date
 * (or a subset of bill IDs that all share the same delivery date).
 */
export async function getLoadsheetData(input: {
  billIds?: string[] | string | null;
  date?: string | string[] | null;
  marketId?: string | string[] | null;
}): Promise<LoadsheetData> {
  const {
    ids: requestedBillIds,
    truncated,
    hadInvalid,
  } = parseBillIdsWithMeta(input.billIds);
  const hasBillIdsInput =
    input.billIds !== undefined && input.billIds !== null;
  const selectedDate = parseSingleDate(input.date);
  const rawMarket = (
    Array.isArray(input.marketId)
      ? (input.marketId[0] ?? "")
      : (input.marketId ?? "")
  ).trim();
  const selectedMarketId = UUID_REGEX.test(rawMarket) ? rawMarket : "";

  const emptyInput =
    (hasBillIdsInput && requestedBillIds.length === 0) ||
    (!hasBillIdsInput && !selectedDate);

  if (emptyInput) {
    const [profile, marketRows] = await Promise.all([
      getBusinessProfileSummary(),
      getBillFilterMarkets(),
    ]);

    return {
      profile,
      selectedBillIds: [],
      selectedBillNumbers: [],
      selectedDate,
      selectedMarketId,
      selectedMarkets: [],
      markets: marketRows,
      rows: [],
      activeBillsCount: 0,
      totalBillAmount: "0.00",
      mixedDatesError: false,
      truncated,
      invalidSelection: hasBillIdsInput && hadInvalid,
    };
  }

  const billFilters: SQL[] = [eq(bills.isSoftDeleted, false)];
  if (requestedBillIds.length > 0) {
    billFilters.push(inArray(bills.id, requestedBillIds));
    if (selectedMarketId) {
      billFilters.push(eq(bills.marketId, selectedMarketId));
    }
  } else {
    billFilters.push(eq(bills.deliveryDate, selectedDate));
    if (selectedMarketId) {
      billFilters.push(eq(bills.marketId, selectedMarketId));
    }
  }
  const billWhereClause = and(...billFilters);

  const [profile, mappedMarkets, matchedBillRows] = await Promise.all([
    getBusinessProfileSummary(),
    getBillFilterMarkets(),
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        deliveryDate: bills.deliveryDate,
        marketId: bills.marketId,
        marketName: bills.marketName,
        marketNameBn: bills.marketNameBn,
        totalAmount: bills.totalAmount,
      })
      .from(bills)
      .where(billWhereClause)
      .orderBy(desc(bills.deliveryDate), asc(bills.billNumber)),
  ]);

  const distinctDates = Array.from(
    new Set(matchedBillRows.map((b) => b.deliveryDate)),
  ).sort();

  // Build selectedMarkets from bill snapshots so soft-deleted markets still render properly.
  const selectedMarketMap = new Map<string, LoadsheetMarketOption>();
  for (const row of matchedBillRows) {
    if (!selectedMarketMap.has(row.marketId)) {
      selectedMarketMap.set(row.marketId, {
        id: row.marketId,
        name: row.marketName,
        nameBn: row.marketNameBn ?? null,
      });
    }
  }
  const selectedMarkets = Array.from(selectedMarketMap.values());

  const dateMismatchWithParam =
    requestedBillIds.length > 0 &&
    Boolean(selectedDate) &&
    distinctDates.some((d) => d !== selectedDate);

  if (distinctDates.length > 1 || dateMismatchWithParam) {
    return {
      profile,
      selectedBillIds: matchedBillRows.map((b) => b.id),
      selectedBillNumbers: matchedBillRows.map((b) => b.billNumber),
      selectedDate: "",
      selectedMarketId,
      selectedMarkets,
      markets: mappedMarkets,
      rows: [],
      activeBillsCount: 0,
      totalBillAmount: "0.00",
      mixedDatesError: true,
      truncated,
      invalidSelection: false,
    };
  }

  const resolvedDate = distinctDates[0] ?? selectedDate;
  const matchedBillIds = matchedBillRows.map((b) => b.id);

  if (matchedBillIds.length === 0) {
    return {
      profile,
      selectedBillIds: [],
      selectedBillNumbers: [],
      selectedDate: resolvedDate,
      selectedMarketId,
      selectedMarkets: [],
      markets: mappedMarkets,
      rows: [],
      activeBillsCount: 0,
      totalBillAmount: "0.00",
      mixedDatesError: false,
      truncated,
      invalidSelection: requestedBillIds.length > 0,
    };
  }

  const groupKeyExpr = sql<string>`coalesce(${billItems.productId}::text, 'deleted:' || ${billItems.productName} || ':' || coalesce(${billItems.baseUnitName}, ${billItems.unitName}))`;

  const groupedRows = await db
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
    .where(inArray(billItems.billId, matchedBillIds))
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
    );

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

  const totalBillAmount = matchedBillRows
    .reduce((acc, row) => acc.plus(row.totalAmount || "0"), new Decimal(0))
    .toFixed(2);

  return {
    profile,
    selectedBillIds: matchedBillIds,
    selectedBillNumbers: matchedBillRows.map((b) => b.billNumber),
    selectedDate: resolvedDate,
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
    mixedDatesError: false,
    truncated,
    invalidSelection: false,
  };
}
