import { Suspense } from "react";
import { and, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import { SimpleGrid, Skeleton, Stack } from "@chakra-ui/react";
import { db } from "@/db/drizzle";
import { bills, customers, markets, products, units } from "@/db/schema";
import { formatDate, getLocalizedName, normalizeLanguage } from "@/lib/i18n";
import { getTodayIsoDate } from "@/lib/money";
import { requireSession } from "@/lib/session";
import {
  DashboardOverview,
  type RecentBillRow,
} from "@/components/dashboard-overview";

async function DashboardContent() {
  const session = await requireSession();
  const lang = normalizeLanguage(session.user.language);
  const today = getTodayIsoDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    todayRows,
    monthRows,
    customersCountRows,
    productsCountRows,
    unitsCountRows,
    marketsCountRows,
    recentBillRows,
  ] = await Promise.all([
    db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${bills.totalAmount}), 0)::text`,
      })
      .from(bills)
      .where(and(eq(bills.billDate, today), eq(bills.isSoftDeleted, false))),
    db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${bills.totalAmount}), 0)::text`,
      })
      .from(bills)
      .where(
        and(
          gte(bills.billDate, monthStart),
          lte(bills.billDate, today),
          eq(bills.isSoftDeleted, false),
        ),
      ),
    db
      .select({ total: count() })
      .from(customers)
      .where(and(eq(customers.isActive, true), eq(customers.isSoftDeleted, false))),
    db
      .select({ total: count() })
      .from(products)
      .where(and(eq(products.isActive, true), eq(products.isSoftDeleted, false))),
    db
      .select({ total: count() })
      .from(units)
      .where(and(eq(units.isActive, true), eq(units.isSoftDeleted, false))),
    db
      .select({ total: count() })
      .from(markets)
      .where(and(eq(markets.isActive, true), eq(markets.isSoftDeleted, false))),
    db
      .select({
        id: bills.id,
        billNumber: bills.billNumber,
        billDate: bills.billDate,
        customerName: bills.customerName,
        customerNameBn: bills.customerNameBn,
        marketName: bills.marketName,
        marketNameBn: bills.marketNameBn,
        totalAmount: bills.totalAmount,
      })
      .from(bills)
      .where(eq(bills.isSoftDeleted, false))
      .orderBy(desc(bills.billDate), desc(bills.createdAt))
      .limit(5),
  ]);

  const recentBills: RecentBillRow[] = recentBillRows.map((row) => ({
    id: row.id,
    billNumber: row.billNumber,
    billDateLabel: formatDate(`${row.billDate}T00:00:00Z`, lang),
    customerName: getLocalizedName(row.customerName, row.customerNameBn, lang),
    marketName: getLocalizedName(row.marketName, row.marketNameBn, lang),
    totalAmount: row.totalAmount,
  }));

  return (
    <DashboardOverview
      data={{
        userName: session.user.name,
        todayTotal: todayRows[0]?.total ?? "0.00",
        todayCount: Number(todayRows[0]?.count ?? 0),
        monthTotal: monthRows[0]?.total ?? "0.00",
        monthCount: Number(monthRows[0]?.count ?? 0),
        activeCustomersCount: customersCountRows[0]?.total ?? 0,
        activeProductsCount: productsCountRows[0]?.total ?? 0,
        activeUnitsCount: unitsCountRows[0]?.total ?? 0,
        activeMarketsCount: marketsCountRows[0]?.total ?? 0,
        recentBills,
      }}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full">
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
