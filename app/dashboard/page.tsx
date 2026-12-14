import { Suspense } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { desc, eq, sql } from "drizzle-orm";
import { SimpleGrid, Skeleton, Stack } from "@chakra-ui/react";
import { db } from "@/db/drizzle";
import { bills } from "@/db/schema";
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
  cacheTag("dashboard-overview");

  const [countsRows, recentBillRows] = await Promise.all([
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

  const counts = countsRows[0];
  const recentBills: RecentBillRow[] = recentBillRows.map((row) => ({
    id: row.id,
    billNumber: row.billNumber,
    billDateLabel: formatDate(`${row.billDate}T00:00:00Z`, lang),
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
