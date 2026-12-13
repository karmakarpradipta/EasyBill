import type { BillDetail, BillDetailItem } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import {
  formatDate,
  formatMessage,
  getLocalizedName,
  getMessages,
  type Language,
  type Messages,
} from "@/lib/i18n";
import {
  formatInr,
  formatInrInWords,
  formatQuantity,
} from "@/lib/money";

const BENGALI_CHAR_REGEX = /[\u0980-\u09FF]/;
const LONG_UNBROKEN_WORD_MAX = 16;
const LONG_UNBROKEN_WORD_CHUNK = 14;

/**
 * Keeps regular words and Bengali ligatures intact while splitting ultra-long
 * unbroken ASCII/Latin strings so narrow PDF table columns never overflow.
 */
export function hyphenatePdfWord(word: string): string[] {
  if (
    !word ||
    word.length <= LONG_UNBROKEN_WORD_MAX ||
    BENGALI_CHAR_REGEX.test(word)
  ) {
    return [word];
  }

  const chunks: string[] = [];
  for (let i = 0; i < word.length; i += LONG_UNBROKEN_WORD_CHUNK) {
    chunks.push(word.slice(i, i + LONG_UNBROKEN_WORD_CHUNK));
  }
  return chunks;
}

export interface CashMemoLineRow {
  id: string;
  position: number;
  productName: string;
  qtyWithUnit: string;
  rateFormatted: string;
  discountFormatted: string;
  amountFormatted: string;
}

export interface CashMemoPageModel {
  pageNumber: number;
  totalPages: number;
  isLastPage: boolean;
  pageLabel: string | null;
  continuedLabel: string | null;
  rows: CashMemoLineRow[];
}

export interface BillCashMemoModel {
  lang: Language;
  copy: Messages;
  copyLabels: [string, string];
  companyName: string;
  companyAddress: string | null;
  companyPhone: string | null;
  hasBrandHeader: boolean;
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
  billNumber: string;
  formattedBillDate: string;
  marketName: string;
  isDeleted: boolean;
  rows: CashMemoLineRow[];
  pages: CashMemoPageModel[];
  subtotalFormatted: string;
  hasDiscount: boolean;
  totalDiscountFormatted: string;
  totalAmountFormatted: string;
  amountInWords: string;
  notes: string | null;
}

/**
 * Formats a line item's discount as `%` for percentage discounts or `₹` for flat discounts.
 */
export function formatLineDiscountLabel(item: BillDetailItem): string {
  if (Number(item.discountAmount) <= 0) {
    return "—";
  }
  if (item.discountType === "percent") {
    return `${formatQuantity(item.discountValue)}%`;
  }
  return formatInr(item.discountAmount);
}

function estimateWrappedLines(text: string | null | undefined, charsPerLine: number): number {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return 0;

  let lines = 0;
  for (const paragraph of trimmed.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let currentLen = 0;
    lines += 1;
    for (const rawWord of words) {
      const segments = hyphenatePdfWord(rawWord);
      for (const seg of segments) {
        if (currentLen === 0) {
          currentLen = seg.length;
        } else if (currentLen + 1 + seg.length <= charsPerLine) {
          currentLen += 1 + seg.length;
        } else {
          lines += 1;
          currentLen = seg.length;
        }
      }
    }
  }
  return Math.max(1, lines);
}

function estimateRowHeightPt(row: CashMemoLineRow): number {
  const itemLines = estimateWrappedLines(row.productName, 19);
  const qtyLines = estimateWrappedLines(row.qtyWithUnit, 10);
  const maxLines = Math.max(1, itemLines, qtyLines);
  return 9 + maxLines * 10.8;
}

/**
 * Splits line items deterministically into fixed-frame A5 pages so every page keeps
 * the full header and footer structure, while totals/amount-in-words appear only on the last page.
 */
function paginateCashMemoRows(params: {
  rows: CashMemoLineRow[];
  hasBrandHeader: boolean;
  companyName: string;
  companyAddress: string | null;
  companyPhone: string | null;
  isDeleted: boolean;
  customerName: string;
  customerPhone: string | null;
  customerAddress: string | null;
  hasDiscount: boolean;
  amountInWordsLabel: string;
  amountInWords: string;
  notes: string | null;
  copy: Messages;
}): CashMemoPageModel[] {
  const { rows, copy } = params;

  const usableHeight = 547; // A5 height (595.28pt) - 36pt page margins - 12pt safety buffer
  const topStripH = 23;
  const brandHeaderH = params.hasBrandHeader
    ? 15 +
      (params.companyName ? 17 : 0) +
      estimateWrappedLines(params.companyAddress, 55) * 10.5 +
      (params.companyPhone ? 10.5 : 0)
    : 0;
  const deletedBannerH = params.isDeleted ? 30 : 0;
  const detailsLeftH =
    12 +
    10 +
    estimateWrappedLines(params.customerName, 24) * 13 +
    (params.customerPhone ? 10.5 : 0) +
    estimateWrappedLines(params.customerAddress, 28) * 10.5;
  const detailsH = Math.max(50, detailsLeftH);
  const tableHeaderH = 20;

  const headerChromeH =
    topStripH + brandHeaderH + deletedBannerH + detailsH + tableHeaderH;

  const notesBlockH = params.notes
    ? 10 + estimateWrappedLines(params.notes, 30) * 10.2
    : 0;
  const footerH = Math.max(56, 14 + notesBlockH + 22);

  const summaryH = (params.hasDiscount ? 58 : 40) +
    9 +
    estimateWrappedLines(
      `${params.amountInWordsLabel} ${params.amountInWords}`,
      54,
    ) * 10.5;

  const budgetWithoutSummary = Math.max(80, usableHeight - headerChromeH - footerH);
  const budgetWithSummary = Math.max(50, budgetWithoutSummary - summaryH);

  if (rows.length === 0) {
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        isLastPage: true,
        pageLabel: null,
        continuedLabel: null,
        rows: [],
      },
    ];
  }

  const heights = rows.map(estimateRowHeightPt);
  const rawChunks: CashMemoLineRow[][] = [];
  let cursor = 0;

  while (cursor < rows.length) {
    const remainingHeight = heights
      .slice(cursor)
      .reduce((sum, h) => sum + h, 0);

    if (remainingHeight <= budgetWithSummary) {
      rawChunks.push(rows.slice(cursor));
      cursor = rows.length;
      break;
    }

    let used = 0;
    let end = cursor;
    while (end < rows.length && (end === cursor || used + heights[end] <= budgetWithoutSummary)) {
      used += heights[end];
      end += 1;
    }

    // Ensure the final page always keeps at least one item row above Subtotal/Grand Total.
    if (end === rows.length && end - cursor > 1) {
      end -= 1;
    }

    rawChunks.push(rows.slice(cursor, end));
    cursor = end;
  }

  const totalPages = rawChunks.length;
  return rawChunks.map((pageRows, idx) => {
    const pageNumber = idx + 1;
    const isLastPage = pageNumber === totalPages;
    return {
      pageNumber,
      totalPages,
      isLastPage,
      pageLabel:
        totalPages > 1
          ? formatMessage(copy.bills.pageOfLabel, {
              current: pageNumber,
              total: totalPages,
            })
          : null,
      continuedLabel:
        !isLastPage
          ? formatMessage(copy.bills.continuedOnPageLabel, {
              next: pageNumber + 1,
            })
          : null,
      rows: pageRows,
    };
  });
}

/**
 * Builds the single shared Cash Memo view model consumed by both the React
 * single-bill view and `@react-pdf/renderer` so both always match 1:1.
 */
export function buildBillCashMemoModel(
  bill: BillDetail,
  businessProfile: BusinessProfileData,
): BillCashMemoModel {
  const lang = businessProfile.billLanguage;
  const copy = getMessages(lang);
  const companyName = businessProfile.businessName?.trim() || "";
  const companyAddress = businessProfile.address?.trim() || null;
  const companyPhone = businessProfile.phone?.trim() || null;
  const hasBrandHeader = Boolean(companyName || companyAddress || companyPhone);
  const customerName = getLocalizedName(bill.customerName, bill.customerNameBn, lang);
  const customerPhone = bill.customerPhone?.trim() || null;
  const customerAddress = bill.customerAddress?.trim() || null;
  const isDeleted = Boolean(bill.isSoftDeleted || bill.deletedAt);
  const hasDiscount = Number(bill.totalDiscount) > 0;
  const amountInWords = formatInrInWords(bill.totalAmount, lang);
  const notes = bill.notes?.trim() || null;

  const rows: CashMemoLineRow[] = bill.items.map((item) => {
    const unitLabel = getLocalizedName(item.unitName, item.unitNameBn, lang);
    return {
      id: item.id,
      position: item.position,
      productName: getLocalizedName(item.productName, item.productNameBn, lang),
      qtyWithUnit: `${formatQuantity(item.quantity)} ${unitLabel}`,
      rateFormatted: formatInr(item.rate),
      discountFormatted: formatLineDiscountLabel(item),
      amountFormatted: formatInr(item.amount),
    };
  });

  const pages = paginateCashMemoRows({
    rows,
    hasBrandHeader,
    companyName,
    companyAddress,
    companyPhone,
    isDeleted,
    customerName,
    customerPhone,
    customerAddress,
    hasDiscount,
    amountInWordsLabel: copy.bills.amountInWordsLabel,
    amountInWords,
    notes,
    copy,
  });

  return {
    lang,
    copy,
    copyLabels: [copy.bills.merchantCopyLabel, copy.bills.customerCopyLabel],
    companyName,
    companyAddress,
    companyPhone,
    hasBrandHeader,
    customerName,
    customerPhone,
    customerAddress,
    billNumber: bill.billNumber,
    formattedBillDate: formatDate(`${bill.billDate}T00:00:00Z`, lang),
    marketName: getLocalizedName(bill.marketName, bill.marketNameBn, lang),
    isDeleted,
    rows,
    pages,
    subtotalFormatted: formatInr(bill.subtotal),
    hasDiscount,
    totalDiscountFormatted: `-${formatInr(bill.totalDiscount)}`,
    totalAmountFormatted: formatInr(bill.totalAmount),
    amountInWords,
    notes,
  };
}
