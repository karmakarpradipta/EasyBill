import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getBillDetail, getBillFormOptions } from "@/lib/bill-form-data";
import { formatMessage, getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BillForm } from "@/components/forms/bill-form";
import { PageHeader, PageShell } from "@/components/ui/page-header";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function EditBillContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const session = await requireSession();
  const { id } = await paramsPromise;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [bill, options] = await Promise.all([
    getBillDetail(id),
    getBillFormOptions(),
  ]);

  if (!bill) {
    notFound();
  }
  if (bill.isSoftDeleted) {
    redirect(`/dashboard/bills/${bill.id}`);
  }

  const t = getMessages(session.user.language);

  return (
    <PageShell
      header={
        <PageHeader
          title={formatMessage(t.bills.editTitle, {
            billNumber: bill.billNumber,
          })}
          backHref="/dashboard/bills"
          backLabel={t.common.back}
        />
      }
    >
      <BillForm options={options} existingBill={bill} />
    </PageShell>
  );
}

export default function EditBillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="56" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <EditBillContent paramsPromise={params} />
    </Suspense>
  );
}
