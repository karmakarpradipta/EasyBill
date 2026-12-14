"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  Flex,
  Stack,
} from "@chakra-ui/react";
import {
  Download,
  Printer,
  RotateCcw,
  SquarePen,
  Trash2,
} from "lucide-react";
import {
  permanentDeleteBills,
  restoreBill,
  softDeleteBill,
} from "@/server/bills";
import { buildBillCashMemoModel } from "@/lib/bill-cash-memo";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile-shared";
import { formatMessage } from "@/lib/i18n";
import {
  getSafePdfFilename,
  openPdfBlobInTab,
  triggerPdfDownload,
} from "@/lib/pdf/browser-actions";
import { CashMemoSheet } from "@/components/cash-memo-sheet";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader, PageShell } from "@/components/ui/page-header";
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

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPermanentDeleteOpen, setIsPermanentDeleteOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [pdfAction, setPdfAction] = useState<"open" | "download" | null>(null);

  const cashMemoModel = useMemo(
    () => buildBillCashMemoModel(bill, businessProfile),
    [bill, businessProfile],
  );

  async function handleOpenPdf() {
    if (pdfAction) return;
    const popup = window.open("", "_blank");
    setPdfAction("open");
    try {
      const { generateBillPdfBlob } = await import("@/lib/pdf/client-pdf");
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
      const { generateBillPdfBlob } = await import("@/lib/pdf/client-pdf");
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
    <PageShell
      header={
        <PageHeader
          backHref={bill.isSoftDeleted ? "/dashboard/trash" : "/dashboard/bills"}
          backLabel={t.common.back}
          title={bill.billNumber}
          actions={
            <>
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
                <Printer size={16} />
                {t.bills.printButton}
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
            </>
          }
        />
      }
    >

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

      <Flex gap="6" wrap="wrap" justify="center" align="stretch">
        {cashMemoModel.copyLabels.map((copyLabel, idx) => (
          <CashMemoSheet
            key={`${bill.id}-react-copy-${idx}`}
            model={cashMemoModel}
            copyLabel={copyLabel}
          />
        ))}
      </Flex>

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
    </PageShell>
  );
}
