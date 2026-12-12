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
  const data = await getLoadsheetData({
    billIds: rawIds ?? "",
  });

  return (
    <BillsLoadsheetPdfView
      billIds={data.selectedBillIds}
      billNumbers={data.selectedBillNumbers}
      activeBillsCount={data.activeBillsCount}
      uniqueItemsCount={data.rows.length}
      totalBillAmount={data.totalBillAmount}
    />
  );
}

export default function BillsLoadsheetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full">
          <Skeleton h="10" w="64" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <BillsLoadsheetContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
