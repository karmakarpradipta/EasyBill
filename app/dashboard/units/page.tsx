import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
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
  const { q } = parseListSearchParams(rawParams);

  const pageData = await queryUnitsPage({ q });

  return (
    <PageShell header={<PageHeader title={t.units.title} />}>
      <UnitsManager
        initialUnits={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        query={q}
      />
    </PageShell>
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
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="40" />
          <Skeleton h="64" w="full" />
        </Stack>
      }
    >
      <UnitsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
