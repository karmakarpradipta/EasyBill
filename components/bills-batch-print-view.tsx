"use client";

import { useCallback } from "react";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import { formatMessage } from "@/lib/i18n";
import { formatInr } from "@/lib/money";
import {
  generateBillsBatchPdfBlob,
  getSafePdfFilename,
} from "@/lib/pdf/client-pdf";
import { useLanguage } from "@/components/language-provider";
import { PdfPreviewShell } from "@/components/pdf-preview-shell";

export function BillsBatchPrintView({
  bills,
  businessProfile,
  totalAmount,
}: {
  bills: BillDetail[];
  businessProfile: BusinessProfileData;
  totalAmount: string;
}) {
  const { t } = useLanguage();

  const billNumbers = bills.map((bill) => bill.billNumber);
  const filename =
    bills.length === 1
      ? getSafePdfFilename(bills[0].billNumber)
      : `bills-batch-${bills.length}.pdf`;

  const generatePdf = useCallback(
    () => generateBillsBatchPdfBlob(bills, businessProfile),
    [bills, businessProfile],
  );

  const subtitle =
    billNumbers.length > 0
      ? formatMessage(t.bills.printBillsSummary, {
          count: bills.length,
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
      hasData={bills.length > 0}
      filename={filename}
      generatePdf={generatePdf}
      showPrintButton
      stats={[
        { label: t.loadsheet.billsCountLabel, value: bills.length },
        { label: t.bills.printTotalAmountLabel, value: formatInr(totalAmount) },
      ]}
      emptyTitle={t.bills.noBillsSelectedForPrintTitle}
      emptyDescription={t.bills.noBillsSelectedForPrintDesc}
      emptyActionLabel={t.loadsheet.backToBills}
    />
  );
}
