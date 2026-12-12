import {
  Document,
  Page,
  renderToBuffer,
  StyleSheet,
  View,
} from "@react-pdf/renderer";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import { formatDate, getLocalizedName, getMessages } from "@/lib/i18n";
import {
  calculatePackBreakdown,
  formatInr,
  formatQuantity,
} from "@/lib/money";
import { registerPdfFonts } from "@/lib/pdf/fonts";
import { PdfText } from "@/lib/pdf/pdf-text";

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 42,
    paddingHorizontal: 32,
    fontSize: 9.5,
    color: "#111827",
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 16,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  businessName: {
    fontSize: 15,
    fontWeight: 700,
    color: "#111827",
  },
  loadsheetHeading: {
    fontSize: 9.5,
    fontWeight: 700,
    letterSpacing: 0.6,
    color: "#4B5563",
  },
  metaBlock: {
    alignItems: "flex-end",
    gap: 2,
    minWidth: 160,
  },
  metaLine: {
    fontSize: 9,
    color: "#374151",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    marginBottom: 14,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#F9FAFB",
    gap: 2,
  },
  statLabel: {
    fontSize: 8,
    color: "#6B7280",
  },
  statValue: {
    fontSize: 13,
    fontWeight: 700,
    color: "#111827",
  },
  table: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 3,
  },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderBottomWidth: 1,
    borderBottomColor: "#D1D5DB",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "flex-start",
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  thText: {
    fontSize: 8.5,
    fontWeight: 700,
    color: "#374151",
  },
  tdMuted: {
    fontSize: 9,
    color: "#4B5563",
  },
  tdBold: {
    fontSize: 9,
    fontWeight: 700,
    color: "#111827",
  },
  emptyRow: {
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 9.5,
    color: "#6B7280",
    textAlign: "center",
  },
  colSl: { width: "6%" },
  colProduct: { width: "28%", paddingRight: 6 },
  colBreakdown: { width: "26%", paddingRight: 6 },
  colBaseQty: { width: "16%", textAlign: "right" },
  colBills: { width: "9%", textAlign: "right" },
  colAmount: { width: "15%", textAlign: "right" },
  pageNumber: {
    position: "absolute",
    bottom: 16,
    right: 32,
    fontSize: 8,
    color: "#9CA3AF",
  },
});

export function LoadsheetPdfDocument({ data }: { data: LoadsheetData }) {
  const copy = getMessages(data.profile.billLanguage);
  const formattedDates =
    data.selectedDates.length > 0
      ? data.selectedDates
          .map((d) => formatDate(`${d}T00:00:00Z`, data.profile.billLanguage))
          .join(", ")
      : "—";
  const selectedMarketName =
    data.selectedMarketId && !data.selectedBillIds.length
      ? (() => {
          const marketObj = data.markets.find(
            (m) => m.id === data.selectedMarketId,
          );
          return marketObj
            ? getLocalizedName(
                marketObj.name,
                marketObj.nameBn,
                data.profile.billLanguage,
              )
            : copy.loadsheet.allMarkets;
        })()
      : data.selectedMarkets.length > 0
        ? data.selectedMarkets
            .map((m) =>
              getLocalizedName(m.name, m.nameBn, data.profile.billLanguage),
            )
            .join(", ")
        : copy.loadsheet.allMarkets;

  const selectedBillsMeta =
    data.selectedBillNumbers.length > 0
      ? data.selectedBillNumbers.length <= 5
        ? data.selectedBillNumbers.join(", ")
        : `${data.selectedBillNumbers.slice(0, 5).join(", ")} +${data.selectedBillNumbers.length - 5}`
      : "";

  return (
    <Document
      title={
        data.selectedDates.length === 1
          ? `${copy.loadsheet.title} - ${data.selectedDates[0]}`
          : `${copy.loadsheet.title} (${data.selectedDates.length} dates)`
      }
      author={data.profile.businessName || copy.common.appName}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <PdfText style={styles.businessName}>
              {data.profile.businessName || copy.common.appName}
            </PdfText>
            <PdfText style={styles.loadsheetHeading}>
              {copy.loadsheet.printTitle}
            </PdfText>
          </View>

          <View style={styles.metaBlock}>
            <PdfText style={styles.metaLine}>
              {`${copy.loadsheet.dateLabel}: ${formattedDates}`}
            </PdfText>
            <PdfText style={styles.metaLine}>
              {`${copy.loadsheet.marketLabel}: ${selectedMarketName}`}
            </PdfText>
            {selectedBillsMeta ? (
              <PdfText style={styles.metaLine}>
                {`${copy.loadsheet.colBillCount}: ${selectedBillsMeta}`}
              </PdfText>
            ) : null}
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <PdfText style={styles.statLabel}>
              {copy.loadsheet.billsCountLabel}
            </PdfText>
            <PdfText style={styles.statValue}>{data.activeBillsCount}</PdfText>
          </View>
          <View style={styles.statCard}>
            <PdfText style={styles.statLabel}>
              {copy.loadsheet.itemsCountLabel}
            </PdfText>
            <PdfText style={styles.statValue}>{data.rows.length}</PdfText>
          </View>
          <View style={styles.statCard}>
            <PdfText style={styles.statLabel}>
              {copy.loadsheet.totalAmountLabel}
            </PdfText>
            <PdfText style={styles.statValue}>
              {formatInr(data.totalBillAmount)}
            </PdfText>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeaderRow} fixed>
            <PdfText style={[styles.thText, styles.colSl]}>
              {copy.loadsheet.colSl}
            </PdfText>
            <PdfText style={[styles.thText, styles.colProduct]}>
              {copy.loadsheet.colProduct}
            </PdfText>
            <PdfText style={[styles.thText, styles.colBreakdown]}>
              {copy.loadsheet.colPackBreakdown}
            </PdfText>
            <PdfText style={[styles.thText, styles.colBaseQty]}>
              {copy.loadsheet.colBaseQty}
            </PdfText>
            <PdfText style={[styles.thText, styles.colBills]}>
              {copy.loadsheet.colBillCount}
            </PdfText>
            <PdfText style={[styles.thText, styles.colAmount]}>
              {copy.loadsheet.colAmount}
            </PdfText>
          </View>

          {data.rows.length === 0 ? (
            <View style={styles.emptyRow}>
              <PdfText style={styles.emptyText}>
                {copy.loadsheet.emptyForFilter}
              </PdfText>
            </View>
          ) : (
            data.rows.map((row, idx) => {
              const isLast = idx === data.rows.length - 1;
              const baseUnitLabel = getLocalizedName(
                row.baseUnitName,
                row.baseUnitNameBn,
                data.profile.billLanguage,
              );
              const breakdownParts = calculatePackBreakdown(
                row.totalBaseQty,
                row.packUnits.map((pack) => ({
                  name: getLocalizedName(
                    pack.name,
                    pack.nameBn,
                    data.profile.billLanguage,
                  ),
                  quantityInBase: pack.quantityInBase,
                })),
                baseUnitLabel,
              );
              const breakdownText =
                breakdownParts
                  .map((part) => `${part.quantity} ${part.unitName}`)
                  .join(" + ") || "—";
              return (
                <View
                  key={row.productId}
                  wrap={false}
                  style={
                    isLast
                      ? [styles.tableRow, styles.tableRowLast]
                      : styles.tableRow
                  }
                >
                  <PdfText style={[styles.tdMuted, styles.colSl]}>
                    {idx + 1}
                  </PdfText>
                  <PdfText style={[styles.tdBold, styles.colProduct]}>
                    {getLocalizedName(
                      row.productName,
                      row.productNameBn,
                      data.profile.billLanguage,
                    )}
                  </PdfText>
                  <PdfText style={[styles.tdBold, styles.colBreakdown]}>
                    {breakdownText}
                  </PdfText>
                  <PdfText style={[styles.tdMuted, styles.colBaseQty]}>
                    {`${formatQuantity(row.totalBaseQty)} ${
                      row.baseUnitSymbol || baseUnitLabel
                    }`}
                  </PdfText>
                  <PdfText style={[styles.tdMuted, styles.colBills]}>
                    {row.billCount}
                  </PdfText>
                  <PdfText style={[styles.tdBold, styles.colAmount]}>
                    {formatInr(row.totalAmount)}
                  </PdfText>
                </View>
              );
            })
          )}
        </View>

        <PdfText
          style={styles.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) =>
            totalPages > 1 ? `${pageNumber} / ${totalPages}` : ""
          }
        />
      </Page>
    </Document>
  );
}

/**
 * Renders a localized A4 delivery loadsheet PDF buffer using `@react-pdf/renderer`.
 */
export async function renderLoadsheetPdfBuffer(
  data: LoadsheetData,
): Promise<Buffer> {
  registerPdfFonts();
  return renderToBuffer(<LoadsheetPdfDocument data={data} />);
}
