"use client";

import { useCallback } from "react";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import { formatMessage } from "@/lib/i18n";
import { formatInr } from "@/lib/money";
import { generateLoadsheetPdfBlob } from "@/lib/pdf/client-pdf";
import { useLanguage } from "@/components/language-provider";
import { PdfPreviewShell } from "@/components/pdf-preview-shell";

export function BillsLoadsheetPdfView({ data }: { data: LoadsheetData }) {
  const { t } = useLanguage();

  const filename =
    data.selectedBillIds.length > 0
      ? `loadsheet-${data.activeBillsCount}-bills.pdf`
      : data.selectedDates.length === 1
        ? `loadsheet-${data.selectedDates[0]}.pdf`
        : data.selectedDates.length > 1
          ? `loadsheet-${data.selectedDates[0]}-to-${data.selectedDates[data.selectedDates.length - 1]}.pdf`
          : "loadsheet.pdf";

  const generatePdf = useCallback(
    () => generateLoadsheetPdfBlob(data),
    [data],
  );

  const subtitle =
    data.selectedBillNumbers.length > 0
      ? formatMessage(t.loadsheet.selectedBillsSummary, {
          count: data.activeBillsCount,
          bills:
            data.selectedBillNumbers.length <= 6
              ? data.selectedBillNumbers.join(", ")
              : `${data.selectedBillNumbers.slice(0, 6).join(", ")} +${data.selectedBillNumbers.length - 6}`,
        })
      : undefined;

  return (
    <PdfPreviewShell
      title={t.loadsheet.previewPageTitle}
      subtitle={subtitle}
      hasData={data.selectedBillIds.length > 0}
      filename={filename}
      generatePdf={generatePdf}
      stats={[
        { label: t.loadsheet.billsCountLabel, value: data.activeBillsCount },
        { label: t.loadsheet.itemsCountLabel, value: data.rows.length },
        {
          label: t.loadsheet.totalAmountLabel,
          value: formatInr(data.totalBillAmount),
        },
      ]}
      emptyTitle={t.loadsheet.noBillsSelectedTitle}
      emptyDescription={t.loadsheet.noBillsSelectedDesc}
      emptyActionLabel={t.loadsheet.backToBills}
    />
  );
}
