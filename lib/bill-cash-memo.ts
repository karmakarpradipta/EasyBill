import type { BillDetail, BillDetailItem } from "@/lib/bill-form-data";
import {
  resolveBusinessProfileText,
  type BusinessProfileData,
} from "@/lib/business-profile-shared";
import {
  BENGALI_CHAR_REGEX,
  formatDate,
  formatMessage,
  getLocalizedName,
  getLocalizedOptionalText,
  getMessages,
  type Language,
  type Messages,
} from "@/lib/i18n";
import {
  formatInr,
  formatInrInWords,
  formatQuantity,
} from "@/lib/money";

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
  formattedDeliveryDate: string;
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

function getSegmentWidthPt(
  segment: string,
  fontSize: number,
  isBold: boolean,
): number {
  const baseUnitPt = (isBold ? 0.554 : 0.527) * fontSize;
  let units = 0;
  for (const ch of segment) {
    if (ch >= "\u0980" && ch <= "\u09FF") {
      units += 0.85;
    } else if ("iIl1|.,:'\"! /\\-()".includes(ch)) {
      units += 0.58;
    } else if ("MW@#%&".includes(ch)) {
      units += 1.45;
    } else if (ch >= "A" && ch <= "Z") {
      units += 1.2;
    } else {
      units += 1.0;
    }
  }
  return units * baseUnitPt;
}

function estimateWrappedLines(
  text: string | null | undefined,
  boxWidthPt: number,
  fontSize: number,
  isBold = false,
): number {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return 0;

  const spaceWidthPt = getSegmentWidthPt(" ", fontSize, isBold);
  let lines = 0;
  for (const paragraph of trimmed.split(/\r?\n/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let currentWidth = 0;
    lines += 1;
    for (const rawWord of words) {
      const segments = hyphenatePdfWord(rawWord);
      for (const seg of segments) {
        const segWidth = getSegmentWidthPt(seg, fontSize, isBold);
        if (currentWidth === 0) {
          currentWidth = segWidth;
        } else if (currentWidth + spaceWidthPt + segWidth <= boxWidthPt) {
          currentWidth += spaceWidthPt + segWidth;
        } else {
          lines += 1;
          currentWidth = segWidth;
        }
      }
    }
  }
  return Math.max(1, lines);
}

function estimateRowHeightPt(row: CashMemoLineRow): number {
  // Usable widths inside A5 (383.53pt content width) after 8pt cell horizontal padding:
  // colItem (35%) = 126.2pt; colQty (17%) = 57.2pt
  const itemLines = estimateWrappedLines(row.productName, 126, 8.3, true);
  const qtyLines = estimateWrappedLines(row.qtyWithUnit, 57, 8.3, false);
  const maxLines = Math.max(1, itemLines, qtyLines);
  return 9 + maxLines * 11.4;
}

/**
 * Splits line items into A5-proportioned pages for the React preview (`CashMemoSheet`)
 * using real TTF glyph widths so screen pagination stays aligned with React-PDF's `Page.layout`.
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

  const usableHeight = 555; // A5 height (595.28pt) - 36pt page margins - 4pt tolerance
  const topStripH = 25;
  const brandHeaderH = params.hasBrandHeader
    ? 14 +
      (params.companyName ? 18 : 0) +
      estimateWrappedLines(params.companyAddress, 360, 8.2) * 11 +
      (params.companyPhone ? 11 : 0)
    : 0;
  const deletedBannerH = params.isDeleted ? 32 : 0;
  // billToCol (54% = 207pt - 16pt = 191pt); Bill To label (~50pt) sits inline beside customerName
  const detailsLeftH =
    12 +
    estimateWrappedLines(params.customerName, 140, 9.5, true) * 13 +
    (params.customerPhone ? 11 : 0) +
    estimateWrappedLines(params.customerAddress, 191, 8.2) * 11;
  const detailsH = Math.max(54, detailsLeftH);
  const tableHeaderH = 21;

  const headerChromeH =
    topStripH + brandHeaderH + deletedBannerH + detailsH + tableHeaderH;

  // footerLeft (56% = 214pt - 16pt = 198pt)
  const notesBlockH = params.notes
    ? 11 + estimateWrappedLines(params.notes, 198, 8) * 10.8
    : 0;
  const footerH = Math.max(56, 12 + notesBlockH + 22);

  const summaryH =
    (params.hasDiscount ? 62 : 43) +
    9 +
    estimateWrappedLines(
      `${params.amountInWordsLabel} ${params.amountInWords}`,
      366,
      8.2,
      true,
    ) *
      11.2;

  const budgetPerPage = Math.max(
    60,
    usableHeight - headerChromeH - summaryH - footerH,
  );

  if (rows.length === 0) {
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        isLastPage: true,
        pageLabel: null,
        rows: [],
      },
    ];
  }

  const heights = rows.map(estimateRowHeightPt);
  const rawChunks: CashMemoLineRow[][] = [];
  let cursor = 0;

  while (cursor < rows.length) {
    let used = 0;
    let end = cursor;
    while (
      end < rows.length &&
      (end === cursor || used + heights[end] <= budgetPerPage)
    ) {
      used += heights[end];
      end += 1;
    }

    rawChunks.push(rows.slice(cursor, end));
    cursor = end;
  }

  const totalPages = rawChunks.length;
  return rawChunks.map((pageRows, idx) => {
    const pageNumber = idx + 1;
    return {
      pageNumber,
      totalPages,
      isLastPage: pageNumber === totalPages,
      pageLabel:
        totalPages > 1
          ? formatMessage(copy.bills.pageOfLabel, {
              current: pageNumber,
              total: totalPages,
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
  const companyName =
    resolveBusinessProfileText(
      businessProfile.businessName,
      businessProfile.businessNameBn,
      lang,
    ) ?? "";
  const companyAddress = resolveBusinessProfileText(
    businessProfile.address,
    businessProfile.addressBn,
    lang,
  );
  const companyPhone = businessProfile.phone?.trim() || null;
  const hasBrandHeader = Boolean(companyName || companyAddress || companyPhone);
  const customerName = getLocalizedName(bill.customerName, bill.customerNameBn, lang);
  const customerPhone = bill.customerPhone?.trim() || null;
  const customerAddress = getLocalizedOptionalText(
    bill.customerAddress,
    bill.customerAddressBn,
    lang,
  );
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
    formattedDeliveryDate: formatDate(`${bill.deliveryDate}T00:00:00Z`, lang),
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
