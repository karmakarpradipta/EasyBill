import { resolveBusinessProfileText } from "@/lib/business-profile-shared";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import {
  formatDate,
  formatMessage,
  getLocalizedName,
  getMessages,
  type Language,
  type Messages,
} from "@/lib/i18n";
import {
  calculatePackBreakdown,
  formatInr,
  formatInrInWords,
} from "@/lib/money";

export interface LoadsheetRowModel {
  productId: string;
  position: number;
  productName: string;
  packBreakdown: string;
  billCount: number;
  amountFormatted: string;
}

export interface LoadsheetModel {
  lang: Language;
  copy: Messages;
  companyName: string;
  formattedDates: string;
  marketLabelText: string;
  selectedBillsSummary: string | null;
  activeBillsCount: number;
  uniqueItemsCount: number;
  totalBillAmountFormatted: string;
  amountInWords: string;
  rows: LoadsheetRowModel[];
  pdfFilename: string;
}

function formatLoadsheetDates(dates: string[], lang: Language): string {
  if (dates.length === 0) return "—";
  if (dates.length <= 3) {
    return dates.map((d) => formatDate(`${d}T00:00:00Z`, lang)).join(", ");
  }
  const first = formatDate(`${dates[0]}T00:00:00Z`, lang);
  const last = formatDate(`${dates[dates.length - 1]}T00:00:00Z`, lang);
  return `${first} – ${last}`;
}

function formatLoadsheetMarkets(data: LoadsheetData, lang: Language, fallback: string): string {
  if (data.selectedMarkets.length > 0) {
    return data.selectedMarkets
      .map((market) => getLocalizedName(market.name, market.nameBn, lang))
      .join(", ");
  }
  if (data.selectedMarketId) {
    const matched = data.markets.find((m) => m.id === data.selectedMarketId);
    if (matched) {
      return getLocalizedName(matched.name, matched.nameBn, lang);
    }
  }
  return fallback;
}

/**
 * Builds the single shared Delivery Loadsheet view model consumed by both the
 * React loadsheet view and `@react-pdf/renderer` so both always match 1:1.
 */
export function buildLoadsheetModel(data: LoadsheetData): LoadsheetModel {
  const lang = data.profile.billLanguage;
  const copy = getMessages(lang);
  const companyName =
    resolveBusinessProfileText(
      data.profile.businessName,
      data.profile.businessNameBn,
      lang,
    ) ?? "";

  const billNumbers = data.selectedBillNumbers;
  const maxVisibleBills = 8;
  const selectedBillsSummary =
    billNumbers.length === 0
      ? null
      : billNumbers.length <= maxVisibleBills
        ? billNumbers.join(", ")
        : `${billNumbers.slice(0, maxVisibleBills).join(", ")} (${formatMessage(copy.loadsheet.moreBillsSuffix, { count: billNumbers.length - maxVisibleBills })})`;

  const pdfFilename =
    data.selectedBillIds.length > 0
      ? `loadsheet-${data.activeBillsCount}-bills.pdf`
      : data.selectedDates.length === 1
        ? `loadsheet-${data.selectedDates[0]}.pdf`
        : data.selectedDates.length > 1
          ? `loadsheet-${data.selectedDates[0]}-to-${data.selectedDates[data.selectedDates.length - 1]}.pdf`
          : "loadsheet.pdf";

  return {
    lang,
    copy,
    companyName,
    formattedDates: formatLoadsheetDates(data.selectedDates, lang),
    marketLabelText: formatLoadsheetMarkets(
      data,
      lang,
      copy.loadsheet.allMarkets,
    ),
    selectedBillsSummary,
    activeBillsCount: data.activeBillsCount,
    uniqueItemsCount: data.rows.length,
    totalBillAmountFormatted: formatInr(data.totalBillAmount),
    amountInWords: formatInrInWords(data.totalBillAmount, lang),
    rows: data.rows.map((row, idx) => {
      const baseUnitLabel = getLocalizedName(
        row.baseUnitName,
        row.baseUnitNameBn,
        lang,
      );
      const breakdownParts = calculatePackBreakdown(
        row.totalBaseQty,
        row.packUnits.map((pack) => ({
          name: getLocalizedName(pack.name, pack.nameBn, lang),
          quantityInBase: pack.quantityInBase,
        })),
        baseUnitLabel,
      );
      const packBreakdown =
        breakdownParts
          .map((part) => `${part.quantity} ${part.unitName}`)
          .join(" + ") || "—";

      return {
        productId: row.productId,
        position: idx + 1,
        productName: getLocalizedName(row.productName, row.productNameBn, lang),
        packBreakdown,
        billCount: row.billCount,
        amountFormatted: formatInr(row.totalAmount),
      };
    }),
    pdfFilename,
  };
}
