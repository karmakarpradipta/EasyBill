import { Suspense } from "react";
import { Heading, Skeleton, Stack } from "@chakra-ui/react";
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
  const { q, status } = parseListSearchParams(rawParams);

  const pageData = await queryMarketsPage({ q, status, lang });

  return (
    <Stack gap="6" w="full">
      <Heading as="h1" size="2xl">
        {t.markets.title}
      </Heading>

      <MarketsManager
        initialMarkets={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        query={q}
        status={status}
      />
    </Stack>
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
        <Stack gap="6" w="full">
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <MarketsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
