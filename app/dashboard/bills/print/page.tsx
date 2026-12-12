import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import Decimal from "decimal.js";
import { getBillsDetailByIds } from "@/lib/bill-form-data";
import { getOrCreateBusinessProfile } from "@/lib/business-profile";
import { requireSession } from "@/lib/session";
import { BillsBatchPrintView } from "@/components/bills-batch-print-view";

async function BillsPrintContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, rawParams, businessProfile] = await Promise.all([
    requireSession(),
    searchParamsPromise,
    getOrCreateBusinessProfile(),
  ]);

  const billDetails = await getBillsDetailByIds(rawParams.ids ?? "");
  const totalAmount = billDetails
    .reduce((sum, bill) => sum.plus(bill.totalAmount), new Decimal(0))
    .toFixed(2);

  return (
    <BillsBatchPrintView
      bills={billDetails}
      businessProfile={businessProfile}
      totalAmount={totalAmount}
    />
  );
}

export default function BillsPrintPage({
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
      <BillsPrintContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
