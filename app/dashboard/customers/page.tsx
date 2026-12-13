import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getMessages } from "@/lib/i18n";
import {
  getCustomerFilterMarkets,
  parseMarketFilterParam,
  queryCustomersPage,
} from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { CustomersManager } from "@/components/customers-manager";

async function CustomersContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, rawParams] = await Promise.all([
    requireSession(),
    searchParamsPromise,
  ]);
  const t = getMessages(session.user.language);
  const { q } = parseListSearchParams(rawParams);
  const selectedMarketId = parseMarketFilterParam(rawParams.market);

  const [pageData, marketOptions] = await Promise.all([
    queryCustomersPage({
      q,
      marketId: selectedMarketId,
    }),
    getCustomerFilterMarkets(),
  ]);

  return (
    <PageShell header={<PageHeader title={t.customers.title} />}>
      <CustomersManager
        initialCustomers={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        markets={marketOptions}
        query={q}
        selectedMarketId={selectedMarketId}
      />
    </PageShell>
  );
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <CustomersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
