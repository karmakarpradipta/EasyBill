import { resolveBusinessProfileText } from "@/lib/business-profile-shared";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import {
  formatDate,
  getLocalizedName,
  getMessages,
  type Language,
  type Messages,
} from "@/lib/i18n";
import { calculatePackBreakdown } from "@/lib/money";

export interface LoadsheetRowModel {
  productId: string;
  position: number;
  productName: string;
  packBreakdown: string;
  billCount: number;
}

export interface LoadsheetModel {
  lang: Language;
  copy: Messages;
  companyName: string;
  formattedDate: string;
  marketLabelText: string;
  activeBillsCount: number;
  uniqueItemsCount: number;
  rows: LoadsheetRowModel[];
  pdfFilename: string;
}

function formatLoadsheetMarkets(
  data: LoadsheetData,
  lang: Language,
  fallback: string,
): string {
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

  const pdfFilename = data.selectedDate
    ? `loadsheet-${data.selectedDate}.pdf`
    : "loadsheet.pdf";

  return {
    lang,
    copy,
    companyName,
    formattedDate: data.selectedDate
      ? formatDate(`${data.selectedDate}T00:00:00Z`, lang)
      : "—",
    marketLabelText: formatLoadsheetMarkets(
      data,
      lang,
      copy.loadsheet.allMarkets,
    ),
    activeBillsCount: data.activeBillsCount,
    uniqueItemsCount: data.rows.length,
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
      };
    }),
    pdfFilename,
  };
}
