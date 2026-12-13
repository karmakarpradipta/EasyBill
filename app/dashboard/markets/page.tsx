import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getMessages, normalizeLanguage } from "@/lib/i18n";
import { queryMarketsPage } from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { MarketsManager } from "@/components/markets-manager";

async function MarketsContent({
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
  const { q } = parseListSearchParams(rawParams);

  const pageData = await queryMarketsPage({ q, lang });

  return (
    <PageShell header={<PageHeader title={t.markets.title} />}>
      <MarketsManager
        initialMarkets={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        query={q}
      />
    </PageShell>
  );
}

export default function MarketsPage({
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
      <MarketsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
