import { Document, Page, StyleSheet, View } from "@react-pdf/renderer";
import {
  buildBillCashMemoModel,
  type BillCashMemoModel,
  type CashMemoPageModel,
} from "@/lib/bill-cash-memo";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import { getMessages } from "@/lib/i18n";
import { PdfText } from "@/lib/pdf/pdf-text";

const BORDER_OUTER = "#1F2937";
const BORDER_INNER = "#D1D5DB";

const styles = StyleSheet.create({
  page: {
    paddingTop: 18,
    paddingBottom: 18,
    paddingHorizontal: 18,
    fontSize: 8,
    color: "#111827",
    backgroundColor: "#FFFFFF",
  },
  pageBorder: {
    position: "absolute",
    top: 18,
    right: 18,
    bottom: 18,
    left: 18,
    borderWidth: 1,
    borderColor: BORDER_OUTER,
  },
  topStrip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  topStripSide: {
    flex: 1,
    fontFamily: "NotoSans",
    fontSize: 6.8,
    color: "#4B5563",
  },
  topStripTitle: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: 700,
    letterSpacing: 1,
    textAlign: "center",
    color: "#111827",
  },
  topStripCopy: {
    flex: 1,
    fontSize: 7,
    fontWeight: 700,
    letterSpacing: 0.4,
    textAlign: "right",
    color: "#374151",
  },
  brandHeader: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: "center",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
    gap: 1.5,
  },
  businessName: {
    fontSize: 12.5,
    fontWeight: 700,
    textAlign: "center",
    color: "#111827",
  },
  brandMetaLine: {
    fontSize: 7.5,
    color: "#374151",
    textAlign: "center",
    lineHeight: 1.3,
  },
  deletedBanner: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: "#FEF2F2",
    borderBottomWidth: 0.75,
    borderBottomColor: "#FECACA",
  },
  deletedBannerTitle: {
    fontSize: 7.5,
    fontWeight: 700,
    color: "#991B1B",
  },
  deletedBannerDesc: {
    fontSize: 6.8,
    color: "#B91C1C",
    marginTop: 1,
  },
  detailsRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  billToCol: {
    width: "54%",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
    gap: 1.5,
  },
  metaCol: {
    width: "46%",
    paddingVertical: 6,
    paddingHorizontal: 8,
    gap: 2.5,
  },
  sectionLabel: {
    fontSize: 6.8,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: "#6B7280",
  },
  customerName: {
    fontSize: 9,
    fontWeight: 700,
    color: "#111827",
    marginTop: 1,
  },
  mutedLine: {
    fontSize: 7.3,
    color: "#374151",
    lineHeight: 1.3,
  },
  metaLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 6,
  },
  metaKey: {
    fontSize: 7.3,
    color: "#4B5563",
  },
  metaVal: {
    fontSize: 7.3,
    color: "#111827",
    textAlign: "right",
    flexShrink: 1,
  },
  metaValBold: {
    fontSize: 7.8,
    fontWeight: 700,
    color: "#111827",
    textAlign: "right",
    flexShrink: 1,
  },
  tableHeaderRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  tableRow: {
    flexDirection: "row",
  },
  tableSpacerRow: {
    flexDirection: "row",
    flexGrow: 1,
  },
  cell: {
    paddingVertical: 4.5,
    paddingHorizontal: 4,
    justifyContent: "center",
  },
  spacerCell: {
    paddingHorizontal: 4,
  },
  cellBorderRight: {
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
  },
  colSl: { width: "6%" },
  colItem: { width: "35%" },
  colQty: { width: "17%" },
  colRate: { width: "14%" },
  colDisc: { width: "12%" },
  colAmount: { width: "16%" },
  thText: {
    fontSize: 7.2,
    fontWeight: 700,
    color: "#111827",
  },
  tdText: {
    fontSize: 7.5,
    color: "#111827",
  },
  tdMuted: {
    fontSize: 7.3,
    color: "#374151",
  },
  tdBold: {
    fontSize: 7.5,
    fontWeight: 700,
    color: "#111827",
  },
  alignRight: {
    textAlign: "right",
  },
  alignCenter: {
    textAlign: "center",
  },
  summaryBlock: {
    borderTopWidth: 0.75,
    borderTopColor: BORDER_INNER,
  },
  summaryRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#E5E7EB",
  },
  summaryGrandRow: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  summaryLabelCell: {
    width: "84%",
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
    justifyContent: "center",
  },
  summaryValueCell: {
    width: "16%",
    paddingVertical: 4,
    paddingHorizontal: 4,
    justifyContent: "center",
  },
  summaryLabel: {
    fontSize: 7.5,
    color: "#374151",
    textAlign: "right",
  },
  summaryValue: {
    fontSize: 7.5,
    fontWeight: 700,
    color: "#111827",
    textAlign: "right",
  },
  grandTotalLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: "#111827",
    textAlign: "right",
  },
  grandTotalValue: {
    fontSize: 8.5,
    fontWeight: 700,
    color: "#111827",
    textAlign: "right",
  },
  wordsStrip: {
    paddingVertical: 4.5,
    paddingHorizontal: 8,
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  wordsLabel: {
    fontSize: 7.2,
    color: "#4B5563",
  },
  wordsValue: {
    fontSize: 7.4,
    fontWeight: 700,
    color: "#111827",
  },
  footerRow: {
    flexDirection: "row",
    minHeight: 54,
  },
  footerRowWithTopBorder: {
    flexDirection: "row",
    minHeight: 54,
    borderTopWidth: 0.75,
    borderTopColor: BORDER_INNER,
  },
  footerLeft: {
    width: "56%",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRightWidth: 0.75,
    borderRightColor: BORDER_INNER,
    justifyContent: "space-between",
    gap: 6,
  },
  footerBottomNotes: {
    gap: 2,
  },
  continuedText: {
    fontSize: 7,
    fontWeight: 700,
    color: "#374151",
  },
  notesText: {
    fontSize: 7.2,
    color: "#374151",
    lineHeight: 1.35,
    marginTop: 1,
  },
  thankYouText: {
    fontSize: 7.2,
    color: "#4B5563",
  },
  footerRight: {
    width: "44%",
    paddingVertical: 6,
    paddingHorizontal: 8,
    justifyContent: "flex-end",
    alignItems: "flex-end",
  },
  signatureBlock: {
    alignItems: "flex-end",
    marginTop: 24,
  },
  signatureLine: {
    width: 96,
    borderTopWidth: 0.75,
    borderTopColor: "#6B7280",
    marginBottom: 2,
  },
  signatureLabel: {
    fontSize: 7.2,
    fontWeight: 700,
    color: "#374151",
    textAlign: "right",
  },
});

function BillPdfCopyPage({
  model,
  page,
  copyLabel,
}: {
  model: BillCashMemoModel;
  page: CashMemoPageModel;
  copyLabel: string;
}) {
  const { copy } = model;

  return (
    <Page size="A5" style={styles.page}>
      <View style={styles.topStrip}>
        <PdfText style={styles.topStripSide}>{page.pageLabel ?? ""}</PdfText>
        <PdfText style={styles.topStripTitle}>
          {copy.bills.invoiceHeading}
        </PdfText>
        <PdfText style={styles.topStripCopy}>{copyLabel}</PdfText>
      </View>

      {model.hasBrandHeader && (
        <View style={styles.brandHeader}>
          {model.companyName && (
            <PdfText style={styles.businessName}>{model.companyName}</PdfText>
          )}
          {model.companyAddress && (
            <PdfText style={styles.brandMetaLine}>
              {model.companyAddress}
            </PdfText>
          )}
          {model.companyPhone && (
            <PdfText style={styles.brandMetaLine}>
              {`${copy.bills.phoneLabel} ${model.companyPhone}`}
            </PdfText>
          )}
        </View>
      )}

      {model.isDeleted && (
        <View style={styles.deletedBanner}>
          <PdfText style={styles.deletedBannerTitle}>
            {copy.bills.deletedBannerTitle}
          </PdfText>
          <PdfText style={styles.deletedBannerDesc}>
            {copy.bills.deletedBannerDesc}
          </PdfText>
        </View>
      )}

      <View style={styles.detailsRow}>
        <View style={styles.billToCol}>
          <PdfText style={styles.sectionLabel}>
            {copy.bills.billToLabel}
          </PdfText>
          <PdfText style={styles.customerName}>{model.customerName}</PdfText>
          {model.customerPhone && (
            <PdfText style={styles.mutedLine}>
              {`${copy.bills.phoneLabel} ${model.customerPhone}`}
            </PdfText>
          )}
          {model.customerAddress && (
            <PdfText style={styles.mutedLine}>{model.customerAddress}</PdfText>
          )}
        </View>

        <View style={styles.metaCol}>
          <View style={styles.metaLine}>
            <PdfText style={styles.metaKey}>
              {copy.bills.invoiceNoLabel}
            </PdfText>
            <PdfText style={styles.metaValBold}>{model.billNumber}</PdfText>
          </View>
          <View style={styles.metaLine}>
            <PdfText style={styles.metaKey}>{copy.bills.dateLabel}</PdfText>
            <PdfText style={styles.metaVal}>{model.formattedBillDate}</PdfText>
          </View>
          <View style={styles.metaLine}>
            <PdfText style={styles.metaKey}>{copy.bills.marketLabel}</PdfText>
            <PdfText style={styles.metaVal}>{model.marketName}</PdfText>
          </View>
        </View>
      </View>

      <View style={styles.tableHeaderRow}>
        <View style={[styles.cell, styles.cellBorderRight, styles.colSl]}>
          <PdfText style={[styles.thText, styles.alignCenter]}>
            {copy.bills.colPrintSl}
          </PdfText>
        </View>
        <View style={[styles.cell, styles.cellBorderRight, styles.colItem]}>
          <PdfText style={styles.thText}>{copy.bills.colPrintItemDesc}</PdfText>
        </View>
        <View style={[styles.cell, styles.cellBorderRight, styles.colQty]}>
          <PdfText style={styles.thText}>{copy.bills.colPrintQty}</PdfText>
        </View>
        <View style={[styles.cell, styles.cellBorderRight, styles.colRate]}>
          <PdfText style={[styles.thText, styles.alignRight]}>
            {copy.bills.colPrintRateInr}
          </PdfText>
        </View>
        <View style={[styles.cell, styles.cellBorderRight, styles.colDisc]}>
          <PdfText style={[styles.thText, styles.alignRight]}>
            {copy.bills.colPrintDiscShort}
          </PdfText>
        </View>
        <View style={[styles.cell, styles.colAmount]}>
          <PdfText style={[styles.thText, styles.alignRight]}>
            {copy.bills.colPrintAmountInr}
          </PdfText>
        </View>
      </View>

      {page.rows.map((row) => (
        <View key={row.id} wrap={false} style={styles.tableRow}>
          <View style={[styles.cell, styles.cellBorderRight, styles.colSl]}>
            <PdfText style={[styles.tdMuted, styles.alignCenter]}>
              {row.position}
            </PdfText>
          </View>
          <View style={[styles.cell, styles.cellBorderRight, styles.colItem]}>
            <PdfText style={styles.tdBold}>{row.productName}</PdfText>
          </View>
          <View style={[styles.cell, styles.cellBorderRight, styles.colQty]}>
            <PdfText style={styles.tdText}>{row.qtyWithUnit}</PdfText>
          </View>
          <View style={[styles.cell, styles.cellBorderRight, styles.colRate]}>
            <PdfText style={[styles.tdText, styles.alignRight]}>
              {row.rateFormatted}
            </PdfText>
          </View>
          <View style={[styles.cell, styles.cellBorderRight, styles.colDisc]}>
            <PdfText style={[styles.tdMuted, styles.alignRight]}>
              {row.discountFormatted}
            </PdfText>
          </View>
          <View style={[styles.cell, styles.colAmount]}>
            <PdfText style={[styles.tdBold, styles.alignRight]}>
              {row.amountFormatted}
            </PdfText>
          </View>
        </View>
      ))}

      <View style={styles.tableSpacerRow}>
        <View style={[styles.spacerCell, styles.cellBorderRight, styles.colSl]} />
        <View style={[styles.spacerCell, styles.cellBorderRight, styles.colItem]} />
        <View style={[styles.spacerCell, styles.cellBorderRight, styles.colQty]} />
        <View style={[styles.spacerCell, styles.cellBorderRight, styles.colRate]} />
        <View style={[styles.spacerCell, styles.cellBorderRight, styles.colDisc]} />
        <View style={[styles.spacerCell, styles.colAmount]} />
      </View>

      {page.isLastPage && (
        <>
          <View style={styles.summaryBlock}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryLabelCell}>
                <PdfText style={styles.summaryLabel}>
                  {copy.bills.subtotalLabel}
                </PdfText>
              </View>
              <View style={styles.summaryValueCell}>
                <PdfText style={styles.summaryValue}>
                  {model.subtotalFormatted}
                </PdfText>
              </View>
            </View>

            {model.hasDiscount && (
              <View style={styles.summaryRow}>
                <View style={styles.summaryLabelCell}>
                  <PdfText style={styles.summaryLabel}>
                    {copy.bills.itemDiscountsLabel}
                  </PdfText>
                </View>
                <View style={styles.summaryValueCell}>
                  <PdfText style={styles.summaryValue}>
                    {model.totalDiscountFormatted}
                  </PdfText>
                </View>
              </View>
            )}

            <View style={styles.summaryGrandRow}>
              <View style={styles.summaryLabelCell}>
                <PdfText style={styles.grandTotalLabel}>
                  {copy.bills.pdfGrandTotalLabel}
                </PdfText>
              </View>
              <View style={styles.summaryValueCell}>
                <PdfText style={styles.grandTotalValue}>
                  {model.totalAmountFormatted}
                </PdfText>
              </View>
            </View>
          </View>

          <View style={styles.wordsStrip}>
            <PdfText style={styles.wordsLabel}>
              {copy.bills.amountInWordsLabel}
            </PdfText>
            <PdfText style={styles.wordsValue}>{model.amountInWords}</PdfText>
          </View>
        </>
      )}

      <View
        style={
          page.isLastPage ? styles.footerRow : styles.footerRowWithTopBorder
        }
      >
        <View style={styles.footerLeft}>
          <View>
            {model.notes && (
              <>
                <PdfText style={styles.sectionLabel}>
                  {copy.bills.notesLabel}
                </PdfText>
                <PdfText style={styles.notesText}>{model.notes}</PdfText>
              </>
            )}
          </View>
          <View style={styles.footerBottomNotes}>
            {page.continuedLabel && (
              <PdfText style={styles.continuedText}>
                {page.continuedLabel}
              </PdfText>
            )}
            <PdfText style={styles.thankYouText}>
              {copy.bills.thankYouNote}
            </PdfText>
          </View>
        </View>

        <View style={styles.footerRight}>
          <View style={styles.signatureBlock}>
            <View style={styles.signatureLine} />
            <PdfText style={styles.signatureLabel}>
              {copy.bills.authorisedSignatoryLabel}
            </PdfText>
          </View>
        </View>
      </View>

      <View style={styles.pageBorder} />
    </Page>
  );
}

function renderBillCopies(
  bill: BillDetail,
  businessProfile: BusinessProfileData,
) {
  const model = buildBillCashMemoModel(bill, businessProfile);
  return model.copyLabels.flatMap((copyLabel, copyIdx) =>
    model.pages.map((page) => (
      <BillPdfCopyPage
        key={`${bill.id}-copy-${copyIdx}-p${page.pageNumber}`}
        model={model}
        page={page}
        copyLabel={copyLabel}
      />
    )),
  );
}

export function BillPdfDocument({
  bill,
  businessProfile,
}: {
  bill: BillDetail;
  businessProfile: BusinessProfileData;
}) {
  return (
    <Document
      title={bill.billNumber}
      author={businessProfile.businessName?.trim() || undefined}
    >
      {renderBillCopies(bill, businessProfile)}
    </Document>
  );
}

export function BillsBatchPdfDocument({
  bills,
  businessProfile,
}: {
  bills: BillDetail[];
  businessProfile: BusinessProfileData;
}) {
  const copy = getMessages(businessProfile.billLanguage);
  const title =
    bills.length === 1
      ? bills[0].billNumber
      : `${copy.bills.title} (${bills.length})`;

  return (
    <Document
      title={title}
      author={businessProfile.businessName?.trim() || undefined}
    >
      {bills.flatMap((bill) => renderBillCopies(bill, businessProfile))}
    </Document>
  );
}
