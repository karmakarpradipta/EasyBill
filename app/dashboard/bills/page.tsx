import { Suspense } from "react";
import NextLink from "next/link";
import {
  Button,
  Heading,
  HStack,
  Skeleton,
  Stack,
} from "@chakra-ui/react";
import { Plus } from "lucide-react";
import {
  getBillFilterMarkets,
  parseBillsFilterParams,
  queryBillsPage,
} from "@/lib/bills-query";
import { getMessages, normalizeLanguage } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BillsManager } from "@/components/bills-manager";

async function BillsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, rawParams] = await Promise.all([
    requireSession(),
    searchParamsPromise,
  ]);
  const lang = normalizeLanguage(session.user.language);
  const t = getMessages(lang);
  const { q, fromDate, toDate, marketId } = parseBillsFilterParams(rawParams);

  const [pageData, marketOptions] = await Promise.all([
    queryBillsPage({
      q,
      fromDate,
      toDate,
      marketId,
      trashed: false,
      lang,
    }),
    getBillFilterMarkets(),
  ]);

  return (
    <Stack gap="6" w="full">
      <HStack justify="space-between" align="center" wrap="wrap" gap="4">
        <Heading as="h1" size="2xl">
          {t.bills.title}
        </Heading>

        <Button asChild size="lg">
          <NextLink href="/dashboard/bills/new">
            <Plus size={18} />
            {t.bills.createButton}
          </NextLink>
        </Button>
      </HStack>

      <BillsManager
        initialBills={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        markets={marketOptions}
        query={q}
        fromDate={fromDate}
        toDate={toDate}
        selectedMarketId={marketId}
      />
    </Stack>
  );
}

export default function BillsPage({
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
      <BillsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
