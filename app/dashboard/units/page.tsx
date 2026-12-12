import { Suspense } from "react";
import { Heading, Skeleton, Stack } from "@chakra-ui/react";
import { getMessages } from "@/lib/i18n";
import { queryUnitsPage } from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { UnitsManager } from "@/components/units-manager";

async function UnitsContent({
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

  const pageData = await queryUnitsPage({ q, status });

  return (
    <Stack gap="6" w="full">
      <Heading as="h1" size="2xl">
        {t.units.title}
      </Heading>

      <UnitsManager
        initialUnits={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        query={q}
        status={status}
      />
    </Stack>
  );
}

export default function UnitsPage({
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
      <UnitsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
