import { Suspense } from "react";
import NextLink from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  Heading,
  HStack,
  IconButton,
  Skeleton,
  Stack,
} from "@chakra-ui/react";
import { ArrowLeft } from "lucide-react";
import { getBillDetail, getBillFormOptions } from "@/lib/bill-form-data";
import { formatMessage, getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BillForm } from "@/components/forms/bill-form";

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
    <Stack gap="6" w="full">
      <HStack gap="2" align="center">
        <IconButton
          asChild
          variant="ghost"
          size="md"
          aria-label={t.common.back}
          title={t.common.back}
        >
          <NextLink href="/dashboard/bills">
            <ArrowLeft size={20} />
          </NextLink>
        </IconButton>
        <Heading as="h1" size="2xl">
          {formatMessage(t.bills.editTitle, { billNumber: bill.billNumber })}
        </Heading>
      </HStack>

      <BillForm options={options} existingBill={bill} />
    </Stack>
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
        <Stack gap="6" w="full">
          <Skeleton h="8" w="56" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <EditBillContent paramsPromise={params} />
    </Suspense>
  );
}
