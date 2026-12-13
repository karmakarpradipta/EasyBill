import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getBillDetail } from "@/lib/bill-form-data";
import { getOrCreateBusinessProfile } from "@/lib/business-profile";
import { requireSession } from "@/lib/session";
import { BillPrintView } from "@/components/bill-print-view";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function BillDetailContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await paramsPromise;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [bill, businessProfile] = await Promise.all([
    getBillDetail(id),
    getOrCreateBusinessProfile(),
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
