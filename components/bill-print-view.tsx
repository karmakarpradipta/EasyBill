"use client";

import { useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  IconButton,
  Image,
  Separator,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import {
  ArrowLeft,
  Download,
  FileText,
  RotateCcw,
  SquarePen,
  Trash2,
} from "lucide-react";
import {
  permanentDeleteBills,
  restoreBill,
  softDeleteBill,
} from "@/server/bills";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import {
  formatDate,
  formatMessage,
  getLocalizedName,
  getMessages,
} from "@/lib/i18n";
import { formatInr, formatQuantity } from "@/lib/money";
import {
  generateBillPdfBlob,
  getSafePdfFilename,
  openPdfBlobInTab,
  triggerPdfDownload,
} from "@/lib/pdf/client-pdf";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toaster } from "@/components/ui/toaster";

export function BillPrintView({
  bill,
  businessProfile,
}: {
  bill: BillDetail;
  businessProfile: BusinessProfileData;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const printCopy = getMessages(businessProfile.billLanguage);
  const formattedBillDate = formatDate(
    `${bill.billDate}T00:00:00Z`,
    businessProfile.billLanguage,
  );

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPermanentDeleteOpen, setIsPermanentDeleteOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [pdfAction, setPdfAction] = useState<"open" | "download" | null>(null);

  async function handleOpenPdf() {
    if (pdfAction) return;
    const popup = window.open("", "_blank");
    setPdfAction("open");
    try {
      const blob = await generateBillPdfBlob(bill, businessProfile);
      openPdfBlobInTab(blob, popup, getSafePdfFilename(bill.billNumber));
    } catch (error) {
      popup?.close();
      toaster.create({
        title: t.common.pdfFailedTitle,
        description:
          error instanceof Error ? error.message : t.common.pdfFailedDefault,
        type: "error",
      });
    } finally {
      setPdfAction(null);
    }
  }

  async function handleDownloadPdf() {
    if (pdfAction) return;
    setPdfAction("download");
    try {
      const blob = await generateBillPdfBlob(bill, businessProfile);
      triggerPdfDownload(blob, getSafePdfFilename(bill.billNumber));
    } catch (error) {
      toaster.create({
        title: t.common.pdfFailedTitle,
        description:
          error instanceof Error ? error.message : t.common.pdfFailedDefault,
        type: "error",
      });
    } finally {
      setPdfAction(null);
    }
  }

  async function handleSoftDelete() {
    setIsMutating(true);
    const result = await softDeleteBill(bill.id);
    setIsMutating(false);

    if (!result.success) {
      toaster.create({
        title: t.bills.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({ title: t.bills.deletedToast, type: "success" });
    setIsDeleteOpen(false);
    router.refresh();
  }

  async function handleRestore() {
    setIsMutating(true);
    const result = await restoreBill(bill.id);
    setIsMutating(false);

    if (!result.success) {
      toaster.create({
        title: t.bills.restoreFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({ title: t.bills.restoredToast, type: "success" });
    router.refresh();
  }

  async function handlePermanentDelete() {
    setIsMutating(true);
    const result = await permanentDeleteBills([bill.id]);
    setIsMutating(false);

    if (!result.success) {
      toaster.create({
        title: t.bills.permanentDeleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({ title: t.bills.permanentDeletedToast, type: "success" });
    setIsPermanentDeleteOpen(false);
    router.push("/dashboard/trash");
    router.refresh();
  }

  return (
    <Stack gap="6" w="full">
      <HStack justify="space-between" wrap="wrap" gap="3">
        <IconButton
          asChild
          variant="ghost"
          size="md"
          aria-label={t.common.back}
          title={t.common.back}
        >
          <NextLink
            href={bill.isSoftDeleted ? "/dashboard/trash" : "/dashboard/bills"}
          >
            <ArrowLeft size={20} />
          </NextLink>
        </IconButton>

        <HStack gap="2" wrap="wrap">
          {bill.isSoftDeleted ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="md"
                loading={isMutating}
                onClick={handleRestore}
              >
                <RotateCcw size={16} />
                {t.bills.restoreButton}
              </Button>
              <Button
                type="button"
                variant="outline"
                colorPalette="red"
                size="md"
                onClick={() => setIsPermanentDeleteOpen(true)}
              >
                <Trash2 size={16} />
                {t.bills.permanentDeleteButton}
              </Button>
            </>
          ) : (
            <>
              <Button asChild variant="outline" colorPalette="green" size="md">
                <NextLink href={`/dashboard/bills/${bill.id}/edit`}>
                  <SquarePen size={16} />
                  {t.common.edit}
                </NextLink>
              </Button>
              <Button
                type="button"
                variant="outline"
                colorPalette="red"
                size="md"
                onClick={() => setIsDeleteOpen(true)}
              >
                <Trash2 size={16} />
                {t.common.delete}
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="md"
            loading={pdfAction === "open"}
            disabled={pdfAction !== null && pdfAction !== "open"}
            onClick={() => void handleOpenPdf()}
          >
            <FileText size={16} />
            {t.bills.openPdf}
          </Button>
          <Button
            type="button"
            size="md"
            loading={pdfAction === "download"}
            disabled={pdfAction !== null && pdfAction !== "download"}
            onClick={() => void handleDownloadPdf()}
          >
            <Download size={16} />
            {t.bills.downloadPdf}
          </Button>
        </HStack>
      </HStack>

      {bill.isSoftDeleted && (
        <Alert.Root status="warning" size="md">
          <Alert.Indicator />
          <Stack gap="0.5">
            <Alert.Title textStyle="sm">
              {t.bills.deletedBannerTitle}
            </Alert.Title>
            <Alert.Description textStyle="xs">
              {t.bills.deletedBannerDesc}
            </Alert.Description>
          </Stack>
        </Alert.Root>
      )}

      <Box
        bg="bg.panel"
        color="fg"
        borderWidth="1px"
        rounded="lg"
        p={{ base: 6, md: 8 }}
      >
        <Stack gap="6">
          <Flex
            direction={{ base: "column", sm: "row" }}
            justify="space-between"
            align={{ base: "flex-start", sm: "flex-start" }}
            gap="6"
          >
            <HStack gap="4" align="flex-start">
              {businessProfile.logoData && (
                <Box boxSize="16" rounded="md" overflow="hidden" flexShrink={0}>
                  <Image
                    src={businessProfile.logoData}
                    alt={businessProfile.businessName || printCopy.common.appName}
                    w="full"
                    h="full"
                    objectFit="contain"
                  />
                </Box>
              )}
              <Stack gap="1">
                <Heading as="h1" size="xl">
                  {businessProfile.businessName || printCopy.common.appName}
                </Heading>
                {businessProfile.address && (
                  <Text textStyle="sm" color="fg.muted" whiteSpace="pre-line">
                    {businessProfile.address}
                  </Text>
                )}
                <HStack gap="4" wrap="wrap">
                  {businessProfile.phone && (
                    <Text textStyle="sm" color="fg.muted">
                      {printCopy.bills.phoneLabel} {businessProfile.phone}
                    </Text>
                  )}
                  {businessProfile.email && (
                    <Text textStyle="sm" color="fg.muted">
                      {businessProfile.email}
                    </Text>
                  )}
                </HStack>
              </Stack>
            </HStack>

            <Stack gap="1" textAlign={{ base: "left", sm: "right" }}>
              <Text
                textStyle="xs"
                fontWeight="bold"
                letterSpacing="wider"
                color="fg.muted"
              >
                {printCopy.bills.invoiceHeading}
              </Text>
              <Text textStyle="lg" fontWeight="bold">
                {printCopy.bills.billNoLabel} {bill.billNumber}
              </Text>
              <Text textStyle="sm" color="fg.muted">
                {printCopy.bills.dateLabel} {formattedBillDate}
              </Text>
              <Text textStyle="sm" color="fg.muted">
                {printCopy.bills.marketLabel}{" "}
                {getLocalizedName(
                  bill.marketName,
                  bill.marketNameBn,
                  businessProfile.billLanguage,
                )}
              </Text>
            </Stack>
          </Flex>

          <Separator />

          <Stack gap="1">
            <Text
              textStyle="xs"
              fontWeight="semibold"
              textTransform="uppercase"
              color="fg.muted"
            >
              {printCopy.bills.billToLabel}
            </Text>
            <Text textStyle="lg" fontWeight="semibold">
              {getLocalizedName(
                bill.customerName,
                bill.customerNameBn,
                businessProfile.billLanguage,
              )}
            </Text>
            {bill.customerPhone && (
              <Text textStyle="sm" color="fg.muted">
                {printCopy.bills.phoneLabel} {bill.customerPhone}
              </Text>
            )}
            {bill.customerAddress && (
              <Text textStyle="sm" color="fg.muted" whiteSpace="pre-line">
                {bill.customerAddress}
              </Text>
            )}
          </Stack>

          <Table.ScrollArea p="px">
            <Table.Root size="md" variant="outline">
              <Table.Header bg="bg.emphasized">
                <Table.Row>
                  <Table.ColumnHeader w="12">
                    {printCopy.bills.colSl}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader>
                    {printCopy.bills.colItem}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader>
                    {printCopy.bills.colPrintUnit}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">
                    {printCopy.bills.colPrintQty}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">
                    {printCopy.bills.colPrintRate}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">
                    {printCopy.bills.colPrintDiscount}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">
                    {printCopy.bills.colPrintAmount}
                  </Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {bill.items.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>{item.position}</Table.Cell>
                    <Table.Cell>
                      <Text fontWeight="medium">
                        {getLocalizedName(
                          item.productName,
                          item.productNameBn,
                          businessProfile.billLanguage,
                        )}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      {getLocalizedName(
                        item.unitName,
                        item.unitNameBn,
                        businessProfile.billLanguage,
                      )}
                    </Table.Cell>
                    <Table.Cell textAlign="end">
                      {formatQuantity(item.quantity)}
                    </Table.Cell>
                    <Table.Cell textAlign="end">
                      {formatInr(item.rate)}
                    </Table.Cell>
                    <Table.Cell textAlign="end">
                      {Number(item.discountAmount) > 0
                        ? formatInr(item.discountAmount)
                        : "—"}
                    </Table.Cell>
                    <Table.Cell textAlign="end" fontWeight="semibold">
                      {formatInr(item.amount)}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>

          <Flex
            direction={{ base: "column", sm: "row" }}
            justify="space-between"
            align="flex-start"
            gap="6"
          >
            <Box flex="1">
              {bill.notes && (
                <Stack gap="1">
                  <Text textStyle="xs" fontWeight="semibold" color="fg.muted">
                    {printCopy.bills.notesLabel}
                  </Text>
                  <Text textStyle="sm" whiteSpace="pre-line">
                    {bill.notes}
                  </Text>
                </Stack>
              )}
            </Box>

            <Stack gap="2" minW={{ base: "full", sm: "64" }}>
              <HStack justify="space-between">
                <Text textStyle="sm" color="fg.muted">
                  {printCopy.bills.subtotalLabel}
                </Text>
                <Text textStyle="sm" fontWeight="medium">
                  {formatInr(bill.subtotal)}
                </Text>
              </HStack>
              {Number(bill.totalDiscount) > 0 && (
                <HStack justify="space-between">
                  <Text textStyle="sm" color="fg.muted">
                    {printCopy.bills.totalDiscountLabel}
                  </Text>
                  <Text textStyle="sm" fontWeight="medium">
                    -{formatInr(bill.totalDiscount)}
                  </Text>
                </HStack>
              )}
              <Separator />
              <HStack justify="space-between">
                <Text textStyle="lg" fontWeight="bold">
                  {printCopy.bills.grandTotalLabel}
                </Text>
                <Text textStyle="lg" fontWeight="bold">
                  {formatInr(bill.totalAmount)}
                </Text>
              </HStack>
            </Stack>
          </Flex>

          <Separator />

          <Text textStyle="sm" color="fg.muted" textAlign="center">
            {printCopy.bills.thankYouNote}
          </Text>
        </Stack>
      </Box>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title={t.bills.deleteModalTitle}
        description={formatMessage(t.bills.deleteConfirmText, {
          billNumber: bill.billNumber,
        })}
        cancelLabel={t.common.cancel}
        confirmLabel={t.common.delete}
        loading={isMutating}
        onConfirm={handleSoftDelete}
      />

      <ConfirmDialog
        open={isPermanentDeleteOpen}
        onOpenChange={setIsPermanentDeleteOpen}
        title={t.bills.permanentDeleteModalTitle}
        description={formatMessage(t.bills.permanentDeleteConfirmSingleText, {
          billNumber: bill.billNumber,
        })}
        cancelLabel={t.common.cancel}
        confirmLabel={t.bills.permanentDeleteButton}
        loading={isMutating}
        onConfirm={handlePermanentDelete}
      />
    </Stack>
  );
}
