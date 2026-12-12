"use client";

import type { ReactElement } from "react";
import { pdf, type DocumentProps } from "@react-pdf/renderer";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import {
  BillPdfDocument,
  BillsBatchPdfDocument,
} from "@/lib/pdf/bill-pdf";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { LoadsheetPdfDocument } from "@/lib/pdf/loadsheet-pdf";

const BLOB_REVOKE_DELAY_MS = 60_000;

async function renderPdfBlob(
  documentElement: ReactElement<DocumentProps>,
): Promise<Blob> {
  registerPdfFonts();
  return pdf(documentElement).toBlob();
}

/**
 * Renders a localized single-bill A4 PDF Blob in the browser.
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
 * Renders a combined A4 PDF Blob for all selected bills in the browser.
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

/**
 * Builds a filesystem-safe `.pdf` filename from a bill number or label.
 */
export function getSafePdfFilename(
  rawName: string,
  fallback = "document",
): string {
  const sanitized = rawName.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${sanitized || fallback}.pdf`;
}

/**
 * Triggers a browser file download for a generated PDF Blob and revokes its
 * object URL after a grace period so the download can finish.
 */
export function triggerPdfDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), BLOB_REVOKE_DELAY_MS);
}

/**
 * Populates a pre-opened popup tab with a generated PDF Blob URL (avoiding
 * async popup-blocker rejection), falling back to a direct download if blocked.
 */
export function openPdfBlobInTab(
  blob: Blob,
  popupWindow: Window | null,
  filename: string,
): void {
  const url = URL.createObjectURL(blob);
  if (popupWindow && !popupWindow.closed) {
    popupWindow.location.href = url;
    window.setTimeout(() => URL.revokeObjectURL(url), BLOB_REVOKE_DELAY_MS);
    return;
  }

  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) {
    URL.revokeObjectURL(url);
    triggerPdfDownload(blob, filename);
    return;
  }
  window.setTimeout(() => URL.revokeObjectURL(url), BLOB_REVOKE_DELAY_MS);
}
