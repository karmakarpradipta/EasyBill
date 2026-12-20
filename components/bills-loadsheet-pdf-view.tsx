"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { Alert, Button, Card, Heading, Stack, Text } from "@chakra-ui/react";
import { Download, Printer } from "lucide-react";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import { buildLoadsheetModel } from "@/lib/loadsheet-model";
import {
  openPdfBlobInTab,
  triggerPdfDownload,
} from "@/lib/pdf/browser-actions";
import { useLanguage } from "@/components/language-provider";
import { LoadsheetSheet } from "@/components/loadsheet-sheet";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { toaster } from "@/components/ui/toaster";

/**
 * Displays the instant Delivery Loadsheet sheet in React matching the A4 PDF
 * layout 1:1, with sticky Print (browser PDF tab) and Download PDF actions.
 */
export function BillsLoadsheetPdfView({ data }: { data: LoadsheetData }) {
  const { t } = useLanguage();
  const [pdfAction, setPdfAction] = useState<"open" | "download" | null>(null);

  const model = useMemo(() => buildLoadsheetModel(data), [data]);

  async function handlePrintPdf() {
    if (pdfAction) return;
    const popup = window.open("", "_blank");
    setPdfAction("open");
    try {
      const { generateLoadsheetPdfBlob } = await import("@/lib/pdf/client-pdf");
      const blob = await generateLoadsheetPdfBlob(data);
      openPdfBlobInTab(blob, popup, model.pdfFilename);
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
      const { generateLoadsheetPdfBlob } = await import("@/lib/pdf/client-pdf");
      const blob = await generateLoadsheetPdfBlob(data);
      triggerPdfDownload(blob, model.pdfFilename);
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

  return (
    <PageShell
      header={
        <PageHeader
          backHref="/dashboard/bills"
          backLabel={t.loadsheet.backToBills}
          title={t.loadsheet.title}
          actions={
            data.activeBillsCount > 0 ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  loading={pdfAction === "open"}
                  disabled={pdfAction !== null && pdfAction !== "open"}
                  onClick={() => void handlePrintPdf()}
                >
                  <Printer size={16} />
                  {t.loadsheet.printButton}
                </Button>
                <Button
                  type="button"
                  size="md"
                  loading={pdfAction === "download"}
                  disabled={pdfAction !== null && pdfAction !== "download"}
                  onClick={() => void handleDownloadPdf()}
                >
                  <Download size={16} />
                  {t.loadsheet.downloadPdf}
                </Button>
              </>
            ) : undefined
          }
        />
      }
    >
      {data.mixedDatesError ? (
        <Card.Root variant="outline" maxW="lg" w="full" mx="auto">
          <Card.Body>
            <Stack gap="4" align="flex-start">
              <Stack gap="1">
                <Heading as="h2" size="md">
                  {t.loadsheet.singleDateOnlyTitle}
                </Heading>
                <Text textStyle="sm" color="fg.muted">
                  {t.loadsheet.singleDateOnlyError}
                </Text>
              </Stack>
              <Button asChild size="sm">
                <NextLink href="/dashboard/bills">
                  {t.loadsheet.backToBills}
                </NextLink>
              </Button>
            </Stack>
          </Card.Body>
        </Card.Root>
      ) : data.activeBillsCount === 0 ? (
        <Card.Root variant="outline" maxW="lg" w="full" mx="auto">
          <Card.Body>
            <Stack gap="4" align="flex-start">
              <Stack gap="1">
                <Heading as="h2" size="md">
                  {data.invalidSelection
                    ? t.loadsheet.noMatchingBillsTitle
                    : data.selectedDate
                      ? t.loadsheet.emptyForFilterTitle
                      : t.loadsheet.noBillsSelectedTitle}
                </Heading>
                <Text textStyle="sm" color="fg.muted">
                  {data.invalidSelection
                    ? t.loadsheet.noMatchingBillsDesc
                    : data.selectedDate
                      ? t.loadsheet.emptyForFilter
                      : t.loadsheet.noBillsSelectedDesc}
                </Text>
              </Stack>
              <Button asChild size="sm">
                <NextLink href="/dashboard/bills">
                  {t.loadsheet.backToBills}
                </NextLink>
              </Button>
            </Stack>
          </Card.Body>
        </Card.Root>
      ) : (
        <Stack gap="4" w="full" maxW="794px" mx="auto">
          {data.truncated && (
            <Alert.Root status="warning" size="md">
              <Alert.Indicator />
              <Alert.Title textStyle="sm">
                {t.loadsheet.truncatedWarning}
              </Alert.Title>
            </Alert.Root>
          )}
          <LoadsheetSheet model={model} />
        </Stack>
      )}
    </PageShell>
  );
}
