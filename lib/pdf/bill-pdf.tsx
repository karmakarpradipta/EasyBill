import {
  Document,
  Image,
  Page,
  renderToBuffer,
  StyleSheet,
  View,
} from "@react-pdf/renderer";
import type { BillDetail } from "@/lib/bill-form-data";
import type { BusinessProfileData } from "@/lib/business-profile";
import { formatDate, getLocalizedName, getMessages } from "@/lib/i18n";
import { formatInr, formatQuantity } from "@/lib/money";
import { getSafePdfLogoData, registerPdfFonts } from "@/lib/pdf/fonts";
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
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 16,
  },
  brandBlock: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    flex: 1,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: "contain",
  },
  brandText: {
    flex: 1,
    gap: 2,
  },
  businessName: {
    fontSize: 15,
    fontWeight: 700,
    color: "#111827",
  },
  mutedLine: {
    fontSize: 8.5,
    color: "#4B5563",
    lineHeight: 1.35,
  },
  metaBlock: {
    alignItems: "flex-end",
    gap: 2,
    minWidth: 155,
  },
  invoiceHeading: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 0.8,
    color: "#6B7280",
  },
  billNumber: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "#111827",
    marginTop: 1,
  },
  deletedBanner: {
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 4,
  },
  deletedBannerTitle: {
    fontSize: 9,
    fontWeight: 700,
    color: "#991B1B",
  },
  deletedBannerDesc: {
    fontSize: 8,
    color: "#B91C1C",
    marginTop: 1,
  },
  billToSection: {
    marginTop: 14,
    marginBottom: 14,
    gap: 2,
  },
  sectionLabel: {
    fontSize: 7.5,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: "#6B7280",
  },
  customerName: {
    fontSize: 11.5,
    fontWeight: 700,
    color: "#111827",
    marginTop: 1,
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
  tdText: {
    fontSize: 9,
    color: "#111827",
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
  colSl: { width: "6%" },
  colItem: { width: "31%", paddingRight: 6 },
  colUnit: { width: "13%", paddingRight: 4 },
  colQty: { width: "10%", textAlign: "right" },
  colRate: { width: "13%", textAlign: "right" },
  colDiscount: { width: "13%", textAlign: "right" },
  colAmount: { width: "14%", textAlign: "right" },
  summaryRow: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 20,
  },
  notesBox: {
    flex: 1,
    gap: 3,
  },
  notesText: {
    fontSize: 8.5,
    color: "#374151",
    lineHeight: 1.4,
  },
  totalsBox: {
    width: 195,
    gap: 5,
  },
  totalLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 9,
    color: "#4B5563",
  },
  totalValue: {
    fontSize: 9.5,
    fontWeight: 700,
    color: "#111827",
  },
  grandTotalDivider: {
    borderTopWidth: 1,
    borderTopColor: "#D1D5DB",
    marginVertical: 2,
  },
  grandTotalLabel: {
    fontSize: 11,
    fontWeight: 700,
    color: "#111827",
  },
  grandTotalValue: {
    fontSize: 11.5,
    fontWeight: 700,
    color: "#111827",
  },
  footer: {
    marginTop: 22,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    alignItems: "center",
  },
  footerText: {
    fontSize: 8.5,
    color: "#6B7280",
    textAlign: "center",
  },
  pageNumber: {
    position: "absolute",
    bottom: 16,
    right: 32,
    fontSize: 8,
    color: "#9CA3AF",
  },
});

function BillPdfPage({
  bill,
  businessProfile,
  showPageNumbers,
}: {
  bill: BillDetail;
  businessProfile: BusinessProfileData;
  showPageNumbers: boolean;
}) {
  const copy = getMessages(businessProfile.billLanguage);
  const formattedBillDate = formatDate(
    `${bill.billDate}T00:00:00Z`,
    businessProfile.billLanguage,
  );
  const safeLogo = getSafePdfLogoData(businessProfile.logoData);

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <View style={styles.brandBlock}>
          {safeLogo && (
            /* eslint-disable-next-line jsx-a11y/alt-text */
            <Image src={safeLogo} style={styles.logo} />
          )}
          <View style={styles.brandText}>
            <PdfText style={styles.businessName}>
              {businessProfile.businessName || copy.common.appName}
            </PdfText>
            {businessProfile.address && (
              <PdfText style={styles.mutedLine}>
                {businessProfile.address}
              </PdfText>
            )}
            {(businessProfile.phone || businessProfile.email) && (
              <PdfText style={styles.mutedLine}>
                {[
                  businessProfile.phone
                    ? `${copy.bills.phoneLabel} ${businessProfile.phone}`
                    : null,
                  businessProfile.email,
                ]
                  .filter(Boolean)
                  .join("  •  ")}
              </PdfText>
            )}
          </View>
        </View>

        <View style={styles.metaBlock}>
          <PdfText style={styles.invoiceHeading}>
            {copy.bills.invoiceHeading}
          </PdfText>
          <PdfText style={styles.billNumber}>
            {`${copy.bills.billNoLabel} ${bill.billNumber}`}
          </PdfText>
          <PdfText style={styles.mutedLine}>
            {`${copy.bills.dateLabel} ${formattedBillDate}`}
          </PdfText>
          <PdfText style={styles.mutedLine}>
            {`${copy.bills.marketLabel} ${getLocalizedName(
              bill.marketName,
              bill.marketNameBn,
              businessProfile.billLanguage,
            )}`}
          </PdfText>
        </View>
      </View>

      {(bill.isSoftDeleted || bill.deletedAt) && (
        <View style={styles.deletedBanner}>
          <PdfText style={styles.deletedBannerTitle}>
            {copy.bills.deletedBannerTitle}
          </PdfText>
          <PdfText style={styles.deletedBannerDesc}>
            {copy.bills.deletedBannerDesc}
          </PdfText>
        </View>
      )}

      <View style={styles.billToSection}>
        <PdfText style={styles.sectionLabel}>
          {copy.bills.billToLabel}
        </PdfText>
        <PdfText style={styles.customerName}>
          {getLocalizedName(
            bill.customerName,
            bill.customerNameBn,
            businessProfile.billLanguage,
          )}
        </PdfText>
        {bill.customerPhone && (
          <PdfText style={styles.mutedLine}>
            {`${copy.bills.phoneLabel} ${bill.customerPhone}`}
          </PdfText>
        )}
        {bill.customerAddress && (
          <PdfText style={styles.mutedLine}>{bill.customerAddress}</PdfText>
        )}
      </View>

      <View style={styles.table}>
        <View style={styles.tableHeaderRow} fixed>
          <PdfText style={[styles.thText, styles.colSl]}>
            {copy.bills.colSl}
          </PdfText>
          <PdfText style={[styles.thText, styles.colItem]}>
            {copy.bills.colItem}
          </PdfText>
          <PdfText style={[styles.thText, styles.colUnit]}>
            {copy.bills.colPrintUnit}
          </PdfText>
          <PdfText style={[styles.thText, styles.colQty]}>
            {copy.bills.colPrintQty}
          </PdfText>
          <PdfText style={[styles.thText, styles.colRate]}>
            {copy.bills.colPrintRate}
          </PdfText>
          <PdfText style={[styles.thText, styles.colDiscount]}>
            {copy.bills.colPrintDiscount}
          </PdfText>
          <PdfText style={[styles.thText, styles.colAmount]}>
            {copy.bills.colPrintAmount}
          </PdfText>
        </View>

        {bill.items.map((item, idx) => {
          const isLast = idx === bill.items.length - 1;
          return (
            <View
              key={item.id}
              wrap={false}
              style={
                isLast
                  ? [styles.tableRow, styles.tableRowLast]
                  : styles.tableRow
              }
            >
              <PdfText style={[styles.tdMuted, styles.colSl]}>
                {item.position}
              </PdfText>
              <PdfText style={[styles.tdBold, styles.colItem]}>
                {getLocalizedName(
                  item.productName,
                  item.productNameBn,
                  businessProfile.billLanguage,
                )}
              </PdfText>
              <PdfText style={[styles.tdMuted, styles.colUnit]}>
                {getLocalizedName(
                  item.unitName,
                  item.unitNameBn,
                  businessProfile.billLanguage,
                )}
              </PdfText>
              <PdfText style={[styles.tdText, styles.colQty]}>
                {formatQuantity(item.quantity)}
              </PdfText>
              <PdfText style={[styles.tdText, styles.colRate]}>
                {formatInr(item.rate)}
              </PdfText>
              <PdfText style={[styles.tdMuted, styles.colDiscount]}>
                {Number(item.discountAmount) > 0
                  ? formatInr(item.discountAmount)
                  : "—"}
              </PdfText>
              <PdfText style={[styles.tdBold, styles.colAmount]}>
                {formatInr(item.amount)}
              </PdfText>
            </View>
          );
        })}
      </View>

      <View style={styles.summaryRow} wrap={false}>
        <View style={styles.notesBox}>
          {bill.notes && (
            <>
              <PdfText style={styles.sectionLabel}>
                {copy.bills.notesLabel}
              </PdfText>
              <PdfText style={styles.notesText}>{bill.notes}</PdfText>
            </>
          )}
        </View>

        <View style={styles.totalsBox}>
          <View style={styles.totalLine}>
            <PdfText style={styles.totalLabel}>
              {copy.bills.subtotalLabel}
            </PdfText>
            <PdfText style={styles.totalValue}>
              {formatInr(bill.subtotal)}
            </PdfText>
          </View>
          {Number(bill.totalDiscount) > 0 && (
            <View style={styles.totalLine}>
              <PdfText style={styles.totalLabel}>
                {copy.bills.totalDiscountLabel}
              </PdfText>
              <PdfText style={styles.totalValue}>
                {`-${formatInr(bill.totalDiscount)}`}
              </PdfText>
            </View>
          )}
          <View style={styles.grandTotalDivider} />
          <View style={styles.totalLine}>
            <PdfText style={styles.grandTotalLabel}>
              {copy.bills.grandTotalLabel}
            </PdfText>
            <PdfText style={styles.grandTotalValue}>
              {formatInr(bill.totalAmount)}
            </PdfText>
          </View>
        </View>
      </View>

      <View style={styles.footer} wrap={false}>
        <PdfText style={styles.footerText}>{copy.bills.thankYouNote}</PdfText>
      </View>

      {showPageNumbers && (
        <PdfText
          style={styles.pageNumber}
          fixed
          render={({ pageNumber, totalPages }) =>
            totalPages > 1 ? `${pageNumber} / ${totalPages}` : ""
          }
        />
      )}
    </Page>
  );
}

export function BillPdfDocument({
  bill,
  businessProfile,
}: {
  bill: BillDetail;
  businessProfile: BusinessProfileData;
}) {
  const copy = getMessages(businessProfile.billLanguage);

  return (
    <Document
      title={bill.billNumber}
      author={businessProfile.businessName || copy.common.appName}
    >
      <BillPdfPage
        bill={bill}
        businessProfile={businessProfile}
        showPageNumbers
      />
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
      author={businessProfile.businessName || copy.common.appName}
    >
      {bills.map((bill) => (
        <BillPdfPage
          key={bill.id}
          bill={bill}
          businessProfile={businessProfile}
          showPageNumbers={bills.length === 1}
        />
      ))}
    </Document>
  );
}

/**
 * Renders a localized A4 invoice PDF buffer using `@react-pdf/renderer`.
 */
export async function renderBillPdfBuffer(
  bill: BillDetail,
  businessProfile: BusinessProfileData,
): Promise<Buffer> {
  registerPdfFonts();
  return renderToBuffer(
    <BillPdfDocument bill={bill} businessProfile={businessProfile} />,
  );
}

/**
 * Renders one combined A4 PDF buffer containing all selected bills (each on its own page).
 */
export async function renderBillsBatchPdfBuffer(
  bills: BillDetail[],
  businessProfile: BusinessProfileData,
): Promise<Buffer> {
  registerPdfFonts();
  return renderToBuffer(
    <BillsBatchPdfDocument bills={bills} businessProfile={businessProfile} />,
  );
}
