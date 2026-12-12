"use client";

import { formatMessage } from "@/lib/i18n";
import { formatInr } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { PdfPreviewShell } from "@/components/pdf-preview-shell";

export function BillsBatchPrintView({
  billIds,
  billNumbers,
  totalAmount,
}: {
  billIds: string[];
  billNumbers: string[];
  totalAmount: string;
}) {
  const { t } = useLanguage();

  const idsParam = billIds.join(",");
  const inlinePdfUrl = `/api/bills/pdf?ids=${encodeURIComponent(idsParam)}`;
  const downloadPdfUrl = `${inlinePdfUrl}&download=1`;

  const subtitle =
    billNumbers.length > 0
      ? formatMessage(t.bills.printBillsSummary, {
          count: billIds.length,
          bills:
            billNumbers.length <= 6
              ? billNumbers.join(", ")
              : `${billNumbers.slice(0, 6).join(", ")} +${billNumbers.length - 6}`,
        })
      : undefined;

  return (
    <PdfPreviewShell
      title={t.bills.printPreviewTitle}
      subtitle={subtitle}
      hasData={billIds.length > 0}
      inlinePdfUrl={inlinePdfUrl}
      downloadPdfUrl={downloadPdfUrl}
      showPrintButton
      stats={[
        { label: t.loadsheet.billsCountLabel, value: billIds.length },
        { label: t.bills.printTotalAmountLabel, value: formatInr(totalAmount) },
      ]}
      emptyTitle={t.bills.noBillsSelectedForPrintTitle}
      emptyDescription={t.bills.noBillsSelectedForPrintDesc}
      emptyActionLabel={t.loadsheet.backToBills}
    />
  );
}
