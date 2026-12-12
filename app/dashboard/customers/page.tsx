import { Suspense } from "react";
import { Heading, Skeleton, Stack } from "@chakra-ui/react";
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
  const { q, status } = parseListSearchParams(rawParams);
  const selectedMarketId = parseMarketFilterParam(rawParams.market);

  const [pageData, marketOptions] = await Promise.all([
    queryCustomersPage({
      q,
      status,
      marketId: selectedMarketId,
    }),
    getCustomerFilterMarkets(),
  ]);

  return (
    <Stack gap="6" w="full">
      <Heading as="h1" size="2xl">
        {t.customers.title}
      </Heading>

      <CustomersManager
        initialCustomers={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        markets={marketOptions}
        query={q}
        status={status}
        selectedMarketId={selectedMarketId}
      />
    </Stack>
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
        <Stack gap="6" w="full">
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <CustomersContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
