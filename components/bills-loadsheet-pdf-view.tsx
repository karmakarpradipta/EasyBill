"use client";

import { formatMessage } from "@/lib/i18n";
import { formatInr } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { PdfPreviewShell } from "@/components/pdf-preview-shell";

export function BillsLoadsheetPdfView({
  billIds,
  billNumbers,
  activeBillsCount,
  uniqueItemsCount,
  totalBillAmount,
}: {
  billIds: string[];
  billNumbers: string[];
  activeBillsCount: number;
  uniqueItemsCount: number;
  totalBillAmount: string;
}) {
  const { t } = useLanguage();

  const idsParam = billIds.join(",");
  const inlinePdfUrl = `/api/loadsheet/pdf?ids=${encodeURIComponent(idsParam)}`;
  const downloadPdfUrl = `${inlinePdfUrl}&download=1`;

  const subtitle =
    billNumbers.length > 0
      ? formatMessage(t.loadsheet.selectedBillsSummary, {
          count: activeBillsCount,
          bills:
            billNumbers.length <= 6
              ? billNumbers.join(", ")
              : `${billNumbers.slice(0, 6).join(", ")} +${billNumbers.length - 6}`,
        })
      : undefined;

  return (
    <PdfPreviewShell
      title={t.loadsheet.previewPageTitle}
      subtitle={subtitle}
      hasData={billIds.length > 0}
      inlinePdfUrl={inlinePdfUrl}
      downloadPdfUrl={downloadPdfUrl}
      stats={[
        { label: t.loadsheet.billsCountLabel, value: activeBillsCount },
        { label: t.loadsheet.itemsCountLabel, value: uniqueItemsCount },
        {
          label: t.loadsheet.totalAmountLabel,
          value: formatInr(totalBillAmount),
        },
      ]}
      emptyTitle={t.loadsheet.noBillsSelectedTitle}
      emptyDescription={t.loadsheet.noBillsSelectedDesc}
      emptyActionLabel={t.loadsheet.backToBills}
    />
  );
}
