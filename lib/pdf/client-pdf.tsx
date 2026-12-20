"use client";

import type { ReactElement } from "react";
import { pdf, type DocumentProps } from "@react-pdf/renderer";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile-shared";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import {
  BillPdfDocument,
  BillsBatchPdfDocument,
} from "@/lib/pdf/bill-pdf";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { LoadsheetPdfDocument } from "@/lib/pdf/loadsheet-pdf";
export {
  getSafePdfFilename,
  openPdfBlobInTab,
  triggerPdfDownload,
} from "@/lib/pdf/browser-actions";

async function renderPdfBlob(
  documentElement: ReactElement<DocumentProps>,
): Promise<Blob> {
  registerPdfFonts();
  return pdf(documentElement).toBlob();
}

/**
 * Renders a localized single-bill A5 PDF Blob in the browser.
 */
export async function generateBillPdfBlob(
  bill: BillDetail,
  businessProfile: BusinessProfileData,
): Promise<Blob> {
  return renderPdfBlob(
    <BillPdfDocument bill={bill} businessProfile={businessProfile} />,
  );
}

/**
 * Renders a combined A5 PDF Blob for all selected bills in the browser.
 */
export async function generateBillsBatchPdfBlob(
  bills: BillDetail[],
  businessProfile: BusinessProfileData,
): Promise<Blob> {
  return renderPdfBlob(
    <BillsBatchPdfDocument bills={bills} businessProfile={businessProfile} />,
  );
}

/**
 * Renders a localized A4 delivery loadsheet PDF Blob in the browser.
 */
export async function generateLoadsheetPdfBlob(
  data: LoadsheetData,
): Promise<Blob> {
  return renderPdfBlob(<LoadsheetPdfDocument data={data} />);
}
