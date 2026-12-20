import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { SimpleGrid, Skeleton, Stack } from "@chakra-ui/react";
import { db } from "@/db/drizzle";
import { bills, productPackUnits, products, units } from "@/db/schema";
import type { PackUnitRow } from "@/components/product-pack-units-dialog";
import type { ProductRateRow } from "@/lib/master-lists-query";
import {
  formatDate,
  getLocalizedName,
  normalizeLanguage,
  type Language,
} from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import {
  DashboardOverview,
  type RecentBillRow,
} from "@/components/dashboard-overview";

async function getCachedDashboardOverview(lang: Language) {
  "use cache";
  cacheLife("minutes");
  cacheTag("dashboard-overview", "products", "units");

  const [countsRows, recentBillRows, productRows] = await Promise.all([
    db
      .select({
        activeBillsCount: sql<number>`(select count(*)::int from "bills" where "is_soft_deleted" = false)`,
        activeCustomersCount: sql<number>`(select count(*)::int from "customers" where "is_soft_deleted" = false)`,
        activeProductsCount: sql<number>`(select count(*)::int from "products" where "is_soft_deleted" = false)`,
        activeUnitsCount: sql<number>`(select count(*)::int from "units" where "is_soft_deleted" = false)`,
        activeMarketsCount: sql<number>`(select count(*)::int from "markets" where "is_soft_deleted" = false)`,
      })
      .from(sql`(select 1) as _dashboard_counts`),
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        deliveryDate: bills.deliveryDate,
        customerName: bills.customerName,
        customerNameBn: bills.customerNameBn,
        marketName: bills.marketName,
        marketNameBn: bills.marketNameBn,
        totalAmount: bills.totalAmount,
      })
      .from(bills)
      .where(eq(bills.isSoftDeleted, false))
      .orderBy(desc(bills.deliveryDate), desc(bills.createdAt))
      .limit(5),
    db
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
      .where(
        and(eq(products.isSoftDeleted, false), eq(units.isSoftDeleted, false)),
      )
      .orderBy(asc(products.name), asc(products.id)),
  ]);

  const productIds = productRows.map((row) => row.id);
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

  const rateProducts: ProductRateRow[] = productRows.map((row) => ({
    id: row.id,
    name: row.name,
    nameBn: row.nameBn ?? null,
    baseUnitName: row.baseUnitName,
    baseUnitNameBn: row.baseUnitNameBn ?? null,
    baseUnitSymbol: row.baseUnitSymbol ?? null,
    defaultRate: row.defaultRate,
    packUnits: packsByProduct.get(row.id) ?? [],
  }));

  const counts = countsRows[0];
  const recentBills: RecentBillRow[] = recentBillRows.map((row) => ({
    id: row.id,
    billNumber: row.billNumber,
    deliveryDateLabel: formatDate(`${row.deliveryDate}T00:00:00Z`, lang),
    customerName: getLocalizedName(row.customerName, row.customerNameBn, lang),
    marketName: getLocalizedName(row.marketName, row.marketNameBn, lang),
    totalAmount: row.totalAmount,
  }));

  return {
    activeBillsCount: counts?.activeBillsCount ?? 0,
    activeCustomersCount: counts?.activeCustomersCount ?? 0,
    activeProductsCount: counts?.activeProductsCount ?? 0,
    activeUnitsCount: counts?.activeUnitsCount ?? 0,
    activeMarketsCount: counts?.activeMarketsCount ?? 0,
    recentBills,
    rateProducts,
  };
}

async function DashboardContent() {
  const session = await requireSession();
  const lang = normalizeLanguage(session.user.language);
  const overview = await getCachedDashboardOverview(lang);

  return (
    <DashboardOverview
      data={{
        userName: session.user.name,
        ...overview,
      }}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="10" w="64" />
          <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
            <Skeleton h="24" />
            <Skeleton h="24" />
            <Skeleton h="24" />
            <Skeleton h="24" />
          </SimpleGrid>
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
