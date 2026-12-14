import { Suspense } from "react";
import { Skeleton, Stack } from "@chakra-ui/react";
import { getBillFormOptions } from "@/lib/bill-form-data";
import { getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BillForm } from "@/components/forms/bill-form";
import { PageHeader, PageShell } from "@/components/ui/page-header";

async function NewBillContent() {
  const [session, options] = await Promise.all([
    requireSession(),
    getBillFormOptions(),
  ]);
  const t = getMessages(session.user.language);

  return (
    <PageShell
      header={
        <PageHeader
          title={t.bills.newTitle}
          backHref="/dashboard/bills"
          backLabel={t.common.back}
        />
      }
    >
      <BillForm options={options} />
    </PageShell>
  );
}

export default function NewBillPage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
          <Skeleton h="8" w="48" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <NewBillContent />
    </Suspense>
  );
}
