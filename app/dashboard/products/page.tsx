import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { getMessages } from "@/lib/i18n";
import {
  getProductFormUnits,
  queryProductsPage,
} from "@/lib/master-lists-query";
import { parseListSearchParams } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { ProductsManager } from "@/components/products-manager";

async function ProductsContent({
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

  const [pageData, unitOptions] = await Promise.all([
    queryProductsPage({ q }),
    getProductFormUnits(),
  ]);

  return (
    <PageShell header={<PageHeader title={t.products.title} />}>
      <ProductsManager
        initialProducts={pageData.items}
        initialNextCursor={pageData.nextCursor}
        initialHasMore={pageData.hasMore}
        units={unitOptions}
        query={q}
      />
    </PageShell>
  );
}

export default function ProductsPage({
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
      <ProductsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
