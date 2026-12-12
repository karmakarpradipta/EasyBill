import { Suspense } from "react";
import NextLink from "next/link";
import {
  Heading,
  HStack,
  IconButton,
  Skeleton,
  Stack,
} from "@chakra-ui/react";
import { ArrowLeft } from "lucide-react";
import { getBillFormOptions } from "@/lib/bill-form-data";
import { getMessages } from "@/lib/i18n";
import { requireSession } from "@/lib/session";
import { BillForm } from "@/components/forms/bill-form";

async function NewBillContent() {
  const session = await requireSession();
  const options = await getBillFormOptions();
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
          {t.bills.newTitle}
        </Heading>
      </HStack>

      <BillForm options={options} />
    </Stack>
  );
}

export default function NewBillPage() {
  return (
    <Suspense
      fallback={
        <Stack gap="6" w="full">
          <Skeleton h="8" w="48" />
          <Skeleton h="96" w="full" />
        </Stack>
      }
    >
      <NewBillContent />
    </Suspense>
  );
}
