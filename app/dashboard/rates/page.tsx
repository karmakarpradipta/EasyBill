import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getMessages } from "@/lib/i18n";
import { queryProductRatesPage } from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { ProductRatesManager } from "@/components/product-rates-manager";

async function DailyRatesContent({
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

  const pageData = await queryProductRatesPage({ q });

  return (
    <PageShell header={<PageHeader title={t.rates.title} />}>
      <ProductRatesManager
        initialProducts={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        query={q}
      />
    </PageShell>
  );
}

export default function DailyRatesPage({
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
      <DailyRatesContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
