import { Document, Page, StyleSheet, View } from "@react-pdf/renderer";
import type { LoadsheetData } from "@/lib/loadsheet-data";
import { buildLoadsheetModel } from "@/lib/loadsheet-model";
import { PdfText } from "@/lib/pdf/pdf-text";

const BORDER_OUTER = "#000000";
const BORDER_INNER = "#000000";
const BORDER_ROW = "#000000";
const TEXT_BLACK = "#000000";

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 22,
    paddingHorizontal: 22,
    fontSize: 9,
    color: TEXT_BLACK,
    backgroundColor: "#FFFFFF",
  },
  pageBorder: {
    position: "absolute",
    top: 22,
    right: 22,
    bottom: 22,
    left: 22,
    borderWidth: 1,
    borderColor: BORDER_OUTER,
  },
  topStrip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
    alignItems: "center",
    justifyContent: "center",
  },
  topStripTitle: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 1,
    textAlign: "center",
    color: TEXT_BLACK,
  },
  detailsRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  metaLeftCol: {
    width: "56%",
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
    gap: 3,
  },
  metaRightCol: {
    width: "44%",
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 3,
  },
  metaLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  metaKey: {
    fontSize: 8.6,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  metaVal: {
    fontSize: 8.8,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
    flexShrink: 1,
    maxWidth: "70%",
  },
  metaValMuted: {
    fontSize: 8.4,
    color: TEXT_BLACK,
    textAlign: "right",
    flexShrink: 1,
    maxWidth: "70%",
  },
  tableHeaderRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: BORDER_ROW,
  },
  tableRowLast: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  cell: {
    paddingVertical: 5,
    paddingHorizontal: 5,
    justifyContent: "center",
  },
  cellBorderRight: {
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
  },
  colSl: { width: "6%" },
  colProduct: { width: "32%" },
  colBreakdown: { width: "38%" },
  colBills: { width: "9%" },
  colAmount: { width: "15%" },
  thText: {
    fontSize: 8.6,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  tdBold: {
    fontSize: 8.8,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  tdMuted: {
    fontSize: 8.7,
    color: TEXT_BLACK,
  },
  alignCenter: {
    textAlign: "center",
  },
  alignRight: {
    textAlign: "right",
  },
  emptyRow: {
    paddingVertical: 18,
    paddingHorizontal: 10,
    alignItems: "center",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  emptyText: {
    fontSize: 9,
    color: TEXT_BLACK,
  },
  grandTotalRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  grandTotalLabelCell: {
    width: "85%",
    paddingVertical: 5.5,
    paddingHorizontal: 8,
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
    justifyContent: "center",
  },
  grandTotalValueCell: {
    width: "15%",
    paddingVertical: 5.5,
    paddingHorizontal: 5,
    justifyContent: "center",
  },
  grandTotalText: {
    fontSize: 9.8,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
  wordsStrip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  wordsLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  wordsValue: {
    fontSize: 8.8,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
});

/**
 * Renders the boxed A4 Delivery Loadsheet PDF matching `LoadsheetSheet` 1:1
 * with currency-style pack breakdowns, 5-column grid, and totals.
 */
export function LoadsheetPdfDocument({ data }: { data: LoadsheetData }) {
  const model = buildLoadsheetModel(data);
  const { copy } = model;

  return (
    <Document
      title={`${copy.loadsheet.title} - ${model.formattedDates}`}
      author={model.companyName || undefined}
    >
      <Page size="A4" style={styles.page}>
        {/* Top title strip */}
        <View style={styles.topStrip}>
          <PdfText style={styles.topStripTitle}>
            {copy.loadsheet.printTitle}
          </PdfText>
        </View>

        {/* Metadata & Data-Only Summary */}
        <View style={styles.detailsRow}>
          <View style={styles.metaLeftCol}>
            <View style={styles.metaLine}>
              <PdfText style={styles.metaKey}>
                {`${copy.loadsheet.dateLabel}:`}
              </PdfText>
              <PdfText style={styles.metaVal}>{model.formattedDates}</PdfText>
            </View>
            <View style={styles.metaLine}>
              <PdfText style={styles.metaKey}>
                {`${copy.loadsheet.marketLabel}:`}
              </PdfText>
              <PdfText style={styles.metaVal}>{model.marketLabelText}</PdfText>
            </View>
            {model.selectedBillsSummary ? (
              <View style={styles.metaLine}>
                <PdfText style={styles.metaKey}>
                  {`${copy.loadsheet.selectedBillsLabel}:`}
                </PdfText>
                <PdfText style={styles.metaValMuted}>
                  {model.selectedBillsSummary}
                </PdfText>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRightCol}>
            <View style={styles.metaLine}>
              <PdfText style={styles.metaKey}>
                {`${copy.loadsheet.billsCountLabel}:`}
              </PdfText>
              <PdfText style={styles.metaVal}>
                {model.activeBillsCount}
              </PdfText>
            </View>
            <View style={styles.metaLine}>
              <PdfText style={styles.metaKey}>
                {`${copy.loadsheet.itemsCountLabel}:`}
              </PdfText>
              <PdfText style={styles.metaVal}>
                {model.uniqueItemsCount}
              </PdfText>
            </View>
            <View style={styles.metaLine}>
              <PdfText style={styles.metaKey}>
                {`${copy.loadsheet.totalAmountLabel}:`}
              </PdfText>
              <PdfText style={styles.metaVal}>
                {model.totalBillAmountFormatted}
              </PdfText>
            </View>
          </View>
        </View>

        {/* 5-Column Item Table */}
        <View>
          <View style={styles.tableHeaderRow}>
            <View style={[styles.cell, styles.cellBorderRight, styles.colSl]}>
              <PdfText style={[styles.thText, styles.alignCenter]}>
                {copy.loadsheet.colPrintSl}
              </PdfText>
            </View>
            <View
              style={[styles.cell, styles.cellBorderRight, styles.colProduct]}
            >
              <PdfText style={styles.thText}>
                {copy.loadsheet.colProduct}
              </PdfText>
            </View>
            <View
              style={[styles.cell, styles.cellBorderRight, styles.colBreakdown]}
            >
              <PdfText style={styles.thText}>
                {copy.loadsheet.colPackBreakdown}
              </PdfText>
            </View>
            <View style={[styles.cell, styles.cellBorderRight, styles.colBills]}>
              <PdfText style={[styles.thText, styles.alignCenter]}>
                {copy.loadsheet.colBillCount}
              </PdfText>
            </View>
            <View style={[styles.cell, styles.colAmount]}>
              <PdfText style={[styles.thText, styles.alignRight]}>
                {copy.loadsheet.colAmountInr}
              </PdfText>
            </View>
          </View>

          {model.rows.length === 0 ? (
            <View style={styles.emptyRow}>
              <PdfText style={styles.emptyText}>
                {copy.loadsheet.emptyForFilter}
              </PdfText>
            </View>
          ) : (
            model.rows.map((row, idx) => {
              const isLast = idx === model.rows.length - 1;
              return (
                <View
                  key={row.productId}
                  wrap={false}
                  style={isLast ? styles.tableRowLast : styles.tableRow}
                >
                  <View
                    style={[styles.cell, styles.cellBorderRight, styles.colSl]}
                  >
                    <PdfText style={[styles.tdMuted, styles.alignCenter]}>
                      {row.position}
                    </PdfText>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      styles.cellBorderRight,
                      styles.colProduct,
                    ]}
                  >
                    <PdfText style={styles.tdBold}>{row.productName}</PdfText>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      styles.cellBorderRight,
                      styles.colBreakdown,
                    ]}
                  >
                    <PdfText style={styles.tdBold}>{row.packBreakdown}</PdfText>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      styles.cellBorderRight,
                      styles.colBills,
                    ]}
                  >
                    <PdfText style={[styles.tdMuted, styles.alignCenter]}>
                      {row.billCount}
                    </PdfText>
                  </View>
                  <View style={[styles.cell, styles.colAmount]}>
                    <PdfText style={[styles.tdBold, styles.alignRight]}>
                      {row.amountFormatted}
                    </PdfText>
                  </View>
                </View>
              );
            })
          )}

          {/* Grand Total Row */}
          <View wrap={false} style={styles.grandTotalRow}>
            <View style={styles.grandTotalLabelCell}>
              <PdfText style={styles.grandTotalText}>
                {copy.loadsheet.grandTotalLabel}
              </PdfText>
            </View>
            <View style={styles.grandTotalValueCell}>
              <PdfText style={styles.grandTotalText}>
                {model.totalBillAmountFormatted}
              </PdfText>
            </View>
          </View>
        </View>

        {/* Amount in Words */}
        <View wrap={false} style={styles.wordsStrip}>
          <PdfText style={styles.wordsLabel}>
            {copy.bills.amountInWordsLabel}
          </PdfText>
          <PdfText style={styles.wordsValue}>{model.amountInWords}</PdfText>
        </View>

        <View fixed style={styles.pageBorder} />
      </Page>
    </Document>
  );
}
