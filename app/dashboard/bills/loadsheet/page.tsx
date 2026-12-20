import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getLoadsheetData } from "@/lib/loadsheet-data";
import { requireSession } from "@/lib/session";
import { BillsLoadsheetPdfView } from "@/components/bills-loadsheet-pdf-view";

async function BillsLoadsheetContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, rawParams] = await Promise.all([
    requireSession(),
    searchParamsPromise,
  ]);

  const rawIds = rawParams.ids;
  const rawDate = rawParams.date;
  const rawMarket = rawParams.market;

  const data = await getLoadsheetData({
    billIds: rawIds !== undefined ? rawIds : undefined,
    date: rawDate,
    marketId: rawMarket,
  });

  return <BillsLoadsheetPdfView data={data} />;
}

export default function BillsLoadsheetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="10" w="64" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <BillsLoadsheetContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
