import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { asc, eq, inArray, and } from "drizzle-orm";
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
import { getTodayIsoDate, type DiscountType } from "@/lib/money";
import { parseBillIds } from "@/lib/loadsheet-data";

export interface BillCustomerOption {
  id: string;
  name: string;
  nameBn: string | null;
  marketId: string;
  marketName: string;
  marketNameBn: string | null;
}

export interface BillMarketOption {
  id: string;
  name: string;
  nameBn: string | null;
}

export interface BillPackOption {
  id: string;
  productId: string;
  name: string;
  nameBn: string | null;
  quantityInBase: string;
  rate: string;
}

export interface BillProductOption {
  id: string;
  name: string;
  nameBn: string | null;
  baseUnitName: string;
  baseUnitNameBn: string | null;
  baseUnitSymbol: string | null;
  baseUnitAllowDecimal: boolean;
  defaultRate: string;
  packUnits: BillPackOption[];
}

export interface BillFormOptions {
  customers: BillCustomerOption[];
  markets: BillMarketOption[];
  products: BillProductOption[];
  todayDate: string;
}

export interface BillDetailItem {
  id: string;
  position: number;
  productId: string | null;
  packUnitId: string | null;
  productName: string;
  productNameBn: string | null;
  unitName: string;
  unitNameBn: string | null;
  baseUnitName: string | null;
  baseUnitNameBn: string | null;
  baseUnitSymbol: string | null;
  quantity: string;
  rate: string;
  discountType: DiscountType;
  discountValue: string;
  grossAmount: string;
  discountAmount: string;
  amount: string;
}

export interface BillDetail {
  id: string;
  billNumber: string;
  billYear: number;
  sequence: number;
  deliveryDate: string;
  customerId: string;
  marketId: string;
  customerName: string;
  customerNameBn: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  customerAddressBn: string | null;
  marketName: string;
  marketNameBn: string | null;
  subtotal: string;
  totalDiscount: string;
  totalAmount: string;
  notes: string | null;
  isSoftDeleted: boolean;
  deletedAt: string | null;
  items: BillDetailItem[];
}

async function getCachedBillFormCatalog(): Promise<
  Omit<BillFormOptions, "todayDate">
> {
  "use cache";
  cacheLife("hours");
  cacheTag("markets", "customers", "products", "units");

  const [customerRows, marketRows, productRows, packRows] = await Promise.all([
    db
      .select({
        id: customers.id,
        name: customers.name,
        nameBn: customers.nameBn,
        marketId: customers.marketId,
        marketName: markets.name,
        marketNameBn: markets.nameBn,
      })
      .from(customers)
      .innerJoin(markets, eq(customers.marketId, markets.id))
      .where(
        and(
          eq(customers.isSoftDeleted, false),
          eq(markets.isSoftDeleted, false),
        ),
      )
      .orderBy(asc(customers.name)),
    db
      .select({
        id: markets.id,
        name: markets.name,
        nameBn: markets.nameBn,
      })
      .from(markets)
      .where(eq(markets.isSoftDeleted, false))
      .orderBy(asc(markets.name)),
    db
      .select({
        id: products.id,
        name: products.name,
        nameBn: products.nameBn,
        baseUnitName: units.name,
        baseUnitNameBn: units.nameBn,
        baseUnitSymbol: units.symbol,
        baseUnitAllowDecimal: units.allowDecimal,
        defaultRate: products.defaultRate,
      })
      .from(products)
      .innerJoin(units, eq(products.baseUnitId, units.id))
      .where(
        and(eq(products.isSoftDeleted, false), eq(units.isSoftDeleted, false)),
      )
      .orderBy(asc(products.name)),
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
      .innerJoin(products, eq(productPackUnits.productId, products.id))
      .where(
        and(
          eq(products.isSoftDeleted, false),
          eq(productPackUnits.isSoftDeleted, false),
        ),
      )
      .orderBy(asc(productPackUnits.name)),
  ]);

  const packsByProduct = new Map<string, BillPackOption[]>();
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
    customers: customerRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      marketId: row.marketId,
      marketName: row.marketName,
      marketNameBn: row.marketNameBn ?? null,
    })),
    markets: marketRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
    })),
    products: productRows.map((row) => ({
      id: row.id,
      name: row.name,
      nameBn: row.nameBn ?? null,
      baseUnitName: row.baseUnitName,
      baseUnitNameBn: row.baseUnitNameBn ?? null,
      baseUnitSymbol: row.baseUnitSymbol ?? null,
      baseUnitAllowDecimal: row.baseUnitAllowDecimal,
      defaultRate: row.defaultRate,
      packUnits: packsByProduct.get(row.id) ?? [],
    })),
  };
}

export async function getBillFormOptions(): Promise<BillFormOptions> {
  const [catalog] = await Promise.all([
    getCachedBillFormCatalog(),
    connection(),
  ]);
  return {
    ...catalog,
    todayDate: getTodayIsoDate(),
  };
}

export async function getBillDetail(id: string): Promise<BillDetail | null> {
  const [billRows, items] = await Promise.all([
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        billYear: bills.billYear,
        sequence: bills.sequence,
        deliveryDate: bills.deliveryDate,
        customerId: bills.customerId,
        marketId: bills.marketId,
        customerName: bills.customerName,
        customerNameBn: bills.customerNameBn,
        customerPhone: bills.customerPhone,
        customerAddress: bills.customerAddress,
        customerAddressBn: bills.customerAddressBn,
        marketName: bills.marketName,
        marketNameBn: bills.marketNameBn,
        subtotal: bills.subtotal,
        totalDiscount: bills.totalDiscount,
        totalAmount: bills.totalAmount,
        notes: bills.notes,
        isSoftDeleted: bills.isSoftDeleted,
        deletedAt: bills.deletedAt,
      })
      .from(bills)
      .where(eq(bills.id, id))
      .limit(1),
    db
      .select({
        id: billItems.id,
        position: billItems.position,
        productId: billItems.productId,
        packUnitId: billItems.packUnitId,
        productName: billItems.productName,
        productNameBn: billItems.productNameBn,
        unitName: billItems.unitName,
        unitNameBn: billItems.unitNameBn,
        baseUnitName: billItems.baseUnitName,
        baseUnitNameBn: billItems.baseUnitNameBn,
        baseUnitSymbol: billItems.baseUnitSymbol,
        quantity: billItems.quantity,
        rate: billItems.rate,
        discountType: billItems.discountType,
        discountValue: billItems.discountValue,
        grossAmount: billItems.grossAmount,
        discountAmount: billItems.discountAmount,
        amount: billItems.amount,
      })
      .from(billItems)
      .where(eq(billItems.billId, id))
      .orderBy(asc(billItems.position)),
  ]);

  const bill = billRows[0];
  if (!bill) return null;

  return {
    id: bill.id,
    billNumber: bill.billNumber,
    billYear: bill.billYear,
    sequence: bill.sequence,
    deliveryDate: bill.deliveryDate,
    customerId: bill.customerId,
    marketId: bill.marketId,
    customerName: bill.customerName,
    customerNameBn: bill.customerNameBn ?? null,
    customerPhone: bill.customerPhone ?? null,
    customerAddress: bill.customerAddress ?? null,
    customerAddressBn: bill.customerAddressBn ?? null,
    marketName: bill.marketName,
    marketNameBn: bill.marketNameBn ?? null,
    subtotal: bill.subtotal,
    totalDiscount: bill.totalDiscount,
    totalAmount: bill.totalAmount,
    notes: bill.notes ?? null,
    isSoftDeleted: bill.isSoftDeleted,
    deletedAt: bill.deletedAt ? bill.deletedAt.toISOString() : null,
    items: items.map((item) => ({
      ...item,
      productNameBn: item.productNameBn ?? null,
      unitNameBn: item.unitNameBn ?? null,
      baseUnitName: item.baseUnitName ?? null,
      baseUnitNameBn: item.baseUnitNameBn ?? null,
      baseUnitSymbol: item.baseUnitSymbol ?? null,
    })),
  };
}

/**
 * Fetches full bill details and line items for multiple active bill IDs in
 * two queries while preserving the caller's selected ID ordering.
 */
export async function getBillsDetailByIds(
  idsInput: string[] | string | null | undefined,
): Promise<BillDetail[]> {
  const uniqueIds = parseBillIds(idsInput);
  if (uniqueIds.length === 0) return [];

  const [billRows, itemRows] = await Promise.all([
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        billYear: bills.billYear,
        sequence: bills.sequence,
        deliveryDate: bills.deliveryDate,
        customerId: bills.customerId,
        marketId: bills.marketId,
        customerName: bills.customerName,
        customerNameBn: bills.customerNameBn,
        customerPhone: bills.customerPhone,
        customerAddress: bills.customerAddress,
        customerAddressBn: bills.customerAddressBn,
        marketName: bills.marketName,
        marketNameBn: bills.marketNameBn,
        subtotal: bills.subtotal,
        totalDiscount: bills.totalDiscount,
        totalAmount: bills.totalAmount,
        notes: bills.notes,
        isSoftDeleted: bills.isSoftDeleted,
        deletedAt: bills.deletedAt,
      })
      .from(bills)
      .where(and(inArray(bills.id, uniqueIds), eq(bills.isSoftDeleted, false))),
    db
      .select({
        id: billItems.id,
        billId: billItems.billId,
        position: billItems.position,
        productId: billItems.productId,
        packUnitId: billItems.packUnitId,
        productName: billItems.productName,
        productNameBn: billItems.productNameBn,
        unitName: billItems.unitName,
        unitNameBn: billItems.unitNameBn,
        baseUnitName: billItems.baseUnitName,
        baseUnitNameBn: billItems.baseUnitNameBn,
        baseUnitSymbol: billItems.baseUnitSymbol,
        quantity: billItems.quantity,
        rate: billItems.rate,
        discountType: billItems.discountType,
        discountValue: billItems.discountValue,
        grossAmount: billItems.grossAmount,
        discountAmount: billItems.discountAmount,
        amount: billItems.amount,
      })
      .from(billItems)
      .where(inArray(billItems.billId, uniqueIds))
      .orderBy(asc(billItems.position)),
  ]);

  const itemsByBillId = new Map<string, BillDetailItem[]>();
  for (const row of itemRows) {
    const list = itemsByBillId.get(row.billId) ?? [];
    list.push({
      id: row.id,
      position: row.position,
      productId: row.productId,
      packUnitId: row.packUnitId,
      productName: row.productName,
      productNameBn: row.productNameBn ?? null,
      unitName: row.unitName,
      unitNameBn: row.unitNameBn ?? null,
      baseUnitName: row.baseUnitName ?? null,
      baseUnitNameBn: row.baseUnitNameBn ?? null,
      baseUnitSymbol: row.baseUnitSymbol ?? null,
      quantity: row.quantity,
      rate: row.rate,
      discountType: row.discountType,
      discountValue: row.discountValue,
      grossAmount: row.grossAmount,
      discountAmount: row.discountAmount,
      amount: row.amount,
    });
    itemsByBillId.set(row.billId, list);
  }

  const billMap = new Map(
    billRows.map((bill) => [
      bill.id,
      {
        id: bill.id,
        billNumber: bill.billNumber,
        billYear: bill.billYear,
        sequence: bill.sequence,
        deliveryDate: bill.deliveryDate,
        customerId: bill.customerId,
        marketId: bill.marketId,
        customerName: bill.customerName,
        customerNameBn: bill.customerNameBn ?? null,
        customerPhone: bill.customerPhone ?? null,
        customerAddress: bill.customerAddress ?? null,
        customerAddressBn: bill.customerAddressBn ?? null,
        marketName: bill.marketName,
        marketNameBn: bill.marketNameBn ?? null,
        subtotal: bill.subtotal,
        totalDiscount: bill.totalDiscount,
        totalAmount: bill.totalAmount,
        notes: bill.notes ?? null,
        isSoftDeleted: bill.isSoftDeleted,
        deletedAt: bill.deletedAt ? bill.deletedAt.toISOString() : null,
        items: itemsByBillId.get(bill.id) ?? [],
      } satisfies BillDetail,
    ]),
  );

  return uniqueIds
    .map((id) => billMap.get(id))
    .filter((bill): bill is BillDetail => Boolean(bill));
}
