import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getBillDetail } from "@/lib/bill-form-data";
import { getBusinessProfileSummary } from "@/lib/business-profile";
import { UUID_REGEX } from "@/lib/pagination";
import { requireSession } from "@/lib/session";
import { BillPrintView } from "@/components/bill-print-view";

async function BillDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const [, { id }] = await Promise.all([requireSession(), paramsPromise]);
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [bill, businessProfile] = await Promise.all([
    getBillDetail(id),
    getBusinessProfileSummary(),
  ]);

  if (!bill) {
    notFound();
  }

  return <BillPrintView bill={bill} businessProfile={businessProfile} />;
}

export default function BillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="10" w="48" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <BillDetailContent paramsPromise={params} />
    </Suspense>
  );
}
