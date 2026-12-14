import { Document, Page, StyleSheet, View } from "@react-pdf/renderer";
import {
  buildBillCashMemoModel,
  type BillCashMemoModel,
} from "@/lib/bill-cash-memo";
import type { BillDetail } from "@/lib/bill-form-data";
import {
  resolveBusinessProfileText,
  type BusinessProfileData,
} from "@/lib/business-profile-shared";
import { formatMessage, getMessages } from "@/lib/i18n";
import { PdfText } from "@/lib/pdf/pdf-text";

const BORDER_OUTER = "#000000";
const BORDER_INNER = "#000000";
const TEXT_BLACK = "#000000";

const styles = StyleSheet.create({
  page: {
    paddingTop: 18,
    paddingBottom: 18,
    paddingHorizontal: 18,
    fontSize: 8.5,
    color: TEXT_BLACK,
    backgroundColor: "#FFFFFF",
  },
  pageFrame: {
    flex: 1,
    flexDirection: "column",
    borderWidth: 1,
    borderColor: BORDER_OUTER,
    backgroundColor: "#FFFFFF",
  },
  flowRegion: {
    flex: 1,
    flexDirection: "column",
    position: "relative",
  },
  columnOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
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
    fontSize: 7.8,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  topStripTitle: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: 1,
    textAlign: "center",
    color: TEXT_BLACK,
  },
  topStripCopy: {
    flex: 1,
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 0.4,
    textAlign: "right",
    color: TEXT_BLACK,
  },
  brandHeader: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    alignItems: "center",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
    gap: 1.5,
    maxHeight: 82,
    overflow: "hidden",
  },
  businessName: {
    fontSize: 13,
    fontWeight: 700,
    textAlign: "center",
    color: TEXT_BLACK,
  },
  brandMetaLine: {
    fontSize: 8.2,
    color: TEXT_BLACK,
    textAlign: "center",
    lineHeight: 1.3,
  },
  deletedBanner: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: "#F3F4F6",
    borderBottomWidth: 0.75,
    borderBottomColor: BORDER_INNER,
  },
  deletedBannerTitle: {
    fontSize: 8.2,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  deletedBannerDesc: {
    fontSize: 7.8,
    color: TEXT_BLACK,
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
  billToHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  billToLabel: {
    fontSize: 8.2,
    fontWeight: 700,
    flexShrink: 0,
    letterSpacing: 0.2,
    color: TEXT_BLACK,
  },
  sectionLabel: {
    fontSize: 8,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: TEXT_BLACK,
  },
  customerName: {
    fontSize: 9.5,
    fontWeight: 700,
    color: TEXT_BLACK,
    flex: 1,
  },
  mutedLine: {
    fontSize: 8.2,
    color: TEXT_BLACK,
    lineHeight: 1.3,
  },
  metaLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 6,
  },
  metaKey: {
    fontSize: 8.2,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  metaVal: {
    fontSize: 8.2,
    color: TEXT_BLACK,
    textAlign: "right",
    flexShrink: 1,
  },
  metaValBold: {
    fontSize: 8.5,
    fontWeight: 700,
    color: TEXT_BLACK,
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
    fontSize: 8,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  tdText: {
    fontSize: 8.3,
    color: TEXT_BLACK,
  },
  tdMuted: {
    fontSize: 8.2,
    color: TEXT_BLACK,
  },
  tdBold: {
    fontSize: 8.3,
    fontWeight: 700,
    color: TEXT_BLACK,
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
    borderBottomColor: BORDER_INNER,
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
    fontSize: 8.2,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
  summaryValue: {
    fontSize: 8.3,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
  grandTotalLabel: {
    fontSize: 9.5,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
  grandTotalValue: {
    fontSize: 9.5,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
  wordsStrip: {
    paddingVertical: 4.5,
    paddingHorizontal: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  wordsLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  wordsValue: {
    fontSize: 8.2,
    fontWeight: 700,
    color: TEXT_BLACK,
  },
  footerRow: {
    flexDirection: "row",
    minHeight: 54,
    maxHeight: 84,
    overflow: "hidden",
    borderTopWidth: 0.75,
    borderTopColor: BORDER_INNER,
    backgroundColor: "#FFFFFF",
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
  notesText: {
    fontSize: 8,
    color: TEXT_BLACK,
    lineHeight: 1.35,
    marginTop: 1,
  },
  thankYouText: {
    fontSize: 8,
    fontWeight: 700,
    color: TEXT_BLACK,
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
    borderTopColor: BORDER_INNER,
    marginBottom: 2,
  },
  signatureLabel: {
    fontSize: 8,
    fontWeight: 700,
    color: TEXT_BLACK,
    textAlign: "right",
  },
});

function BillPdfCopyPage({
  model,
  copyLabel,
}: {
  model: BillCashMemoModel;
  copyLabel: string;
}) {
  const { copy } = model;

  return (
    <Page
      size="A5"
      style={styles.page}
      layout={({ children, subPageNumber, subPageTotalPages }) => {
        const current = subPageNumber ?? 1;
        const total = subPageTotalPages ?? 1;
        const isLastPage = current >= total;
        const pageLabel =
          total > 1
            ? formatMessage(copy.bills.pageOfLabel, { current, total })
            : "";

        return (
          <View style={styles.pageFrame}>
            <View style={styles.topStrip}>
              <PdfText style={styles.topStripSide}>{pageLabel}</PdfText>
              <PdfText style={styles.topStripTitle}>
                {copy.bills.invoiceHeading}
              </PdfText>
              <PdfText style={styles.topStripCopy}>{copyLabel}</PdfText>
            </View>

            {model.hasBrandHeader && (
              <View style={styles.brandHeader}>
                {model.companyName && (
                  <PdfText style={styles.businessName}>
                    {model.companyName}
                  </PdfText>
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
                <View style={styles.billToHeaderRow}>
                  <PdfText style={styles.billToLabel}>
                    {copy.bills.billToLabel}
                  </PdfText>
                  <PdfText style={styles.customerName}>
                    {model.customerName}
                  </PdfText>
                </View>
                {model.customerPhone && (
                  <PdfText style={styles.mutedLine}>
                    {`${copy.bills.phoneLabel} ${model.customerPhone}`}
                  </PdfText>
                )}
                {model.customerAddress && (
                  <PdfText style={styles.mutedLine}>
                    {model.customerAddress}
                  </PdfText>
                )}
              </View>

              <View style={styles.metaCol}>
                <View style={styles.metaLine}>
                  <PdfText style={styles.metaKey}>
                    {copy.bills.invoiceNoLabel}
                  </PdfText>
                  <PdfText style={styles.metaValBold}>
                    {model.billNumber}
                  </PdfText>
                </View>
                <View style={styles.metaLine}>
                  <PdfText style={styles.metaKey}>
                    {copy.bills.dateLabel}
                  </PdfText>
                  <PdfText style={styles.metaVal}>
                    {model.formattedBillDate}
                  </PdfText>
                </View>
                <View style={styles.metaLine}>
                  <PdfText style={styles.metaKey}>
                    {copy.bills.marketLabel}
                  </PdfText>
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
              <View
                style={[styles.cell, styles.cellBorderRight, styles.colItem]}
              >
                <PdfText style={styles.thText}>
                  {copy.bills.colPrintItemDesc}
                </PdfText>
              </View>
              <View style={[styles.cell, styles.cellBorderRight, styles.colQty]}>
                <PdfText style={styles.thText}>{copy.bills.colPrintQty}</PdfText>
              </View>
              <View
                style={[styles.cell, styles.cellBorderRight, styles.colRate]}
              >
                <PdfText style={[styles.thText, styles.alignRight]}>
                  {copy.bills.colPrintRateInr}
                </PdfText>
              </View>
              <View
                style={[styles.cell, styles.cellBorderRight, styles.colDisc]}
              >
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

            <View style={styles.flowRegion}>
              <View style={styles.columnOverlay}>
                <View
                  style={[styles.spacerCell, styles.cellBorderRight, styles.colSl]}
                />
                <View
                  style={[
                    styles.spacerCell,
                    styles.cellBorderRight,
                    styles.colItem,
                  ]}
                />
                <View
                  style={[
                    styles.spacerCell,
                    styles.cellBorderRight,
                    styles.colQty,
                  ]}
                />
                <View
                  style={[
                    styles.spacerCell,
                    styles.cellBorderRight,
                    styles.colRate,
                  ]}
                />
                <View
                  style={[
                    styles.spacerCell,
                    styles.cellBorderRight,
                    styles.colDisc,
                  ]}
                />
                <View style={[styles.spacerCell, styles.colAmount]} />
              </View>
              {children}
            </View>

            <View style={styles.summaryBlock}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryLabelCell}>
                  <PdfText style={styles.summaryLabel}>
                    {copy.bills.subtotalLabel}
                  </PdfText>
                </View>
                <View style={styles.summaryValueCell}>
                  <PdfText style={styles.summaryValue}>
                    {isLastPage ? model.subtotalFormatted : "\u00A0"}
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
                      {isLastPage ? model.totalDiscountFormatted : "\u00A0"}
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
                    {isLastPage ? model.totalAmountFormatted : "\u00A0"}
                  </PdfText>
                </View>
              </View>
            </View>

            <View style={styles.wordsStrip}>
              <PdfText style={styles.wordsLabel}>
                {copy.bills.amountInWordsLabel}
              </PdfText>
              <PdfText style={[styles.wordsValue, { opacity: isLastPage ? 1 : 0 }]}>
                {model.amountInWords}
              </PdfText>
            </View>

            <View style={styles.footerRow}>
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
                <PdfText style={styles.thankYouText}>
                  {copy.bills.thankYouNote}
                </PdfText>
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
          </View>
        );
      }}
    >
      {model.rows.map((row) => (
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
    </Page>
  );
}

function renderBillCopies(
  bill: BillDetail,
  businessProfile: BusinessProfileData,
) {
  const model = buildBillCashMemoModel(bill, businessProfile);
  return model.copyLabels.map((copyLabel, copyIdx) => (
    <BillPdfCopyPage
      key={`${bill.id}-copy-${copyIdx}`}
      model={model}
      copyLabel={copyLabel}
    />
  ));
}

export function BillPdfDocument({
  bill,
  businessProfile,
}: {
  bill: BillDetail;
  businessProfile: BusinessProfileData;
}) {
  const companyName =
    resolveBusinessProfileText(
      businessProfile.businessName,
      businessProfile.businessNameBn,
      businessProfile.billLanguage,
    ) ?? undefined;

  return (
    <Document
      title={bill.billNumber}
      author={companyName}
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
  const companyName =
    resolveBusinessProfileText(
      businessProfile.businessName,
      businessProfile.businessNameBn,
      businessProfile.billLanguage,
    ) ?? undefined;
  const title =
    bills.length === 1
      ? bills[0].billNumber
      : `${copy.bills.title} (${bills.length})`;

  return (
    <Document
      title={title}
      author={companyName}
    >
      {bills.flatMap((bill) => renderBillCopies(bill, businessProfile))}
    </Document>
  );
}
