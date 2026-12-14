import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Skeleton, Stack } from "@chakra-ui/react";
import { normalizeLanguage } from "@/lib/i18n";
import { UUID_REGEX } from "@/lib/loadsheet-data";
import {
  getProductDetail,
  getProductFormUnits,
} from "@/lib/master-lists-query";
import { requireSession } from "@/lib/session";
import { ProductDetailView } from "@/components/product-detail-view";

async function ProductDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [session, { id }] = await Promise.all([
    requireSession(),
    paramsPromise,
  ]);
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const lang = normalizeLanguage(session.user.language);
  const [product, units] = await Promise.all([
    getProductDetail(id, lang),
    getProductFormUnits(),
  ]);

  if (!product) {
    notFound();
  }

  return <ProductDetailView product={product} units={units} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="10" w="48" />
          <Skeleton h="48" w="full" />
          <Skeleton h="72" w="full" />
        </Stack>
      }
    >
      <ProductDetailContent paramsPromise={params} />
    </Suspense>
  );
}
