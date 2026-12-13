"use client";

import { Box, Flex, Text } from "@chakra-ui/react";
import type { BillCashMemoModel, CashMemoPageModel } from "@/lib/bill-cash-memo";

const BORDER_OUTER = "1px solid #1F2937";
const BORDER_INNER = "0.75pt solid #D1D5DB";

const COL_WIDTHS = {
  sl: "6%",
  item: "35%",
  qty: "17%",
  rate: "14%",
  disc: "12%",
  amount: "16%",
} as const;

/**
 * Renders one A5-proportioned Cash Memo page card matching `BillPdfCopyPage` 1:1.
 */
function CashMemoSheetPage({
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
    <Box
      bg="white"
      color="#111827"
      w="full"
      minH={{ base: "auto", md: "210mm" }}
      p="18pt"
      boxShadow="sm"
      borderWidth="1px"
      borderColor="border.muted"
      display="flex"
      flexDirection="column"
      fontSize="8pt"
      lineHeight="1.25"
    >
      <Flex
        direction="column"
        flex="1"
        border={BORDER_OUTER}
        minH="full"
      >
        <Flex
          align="center"
          py="5pt"
          px="8pt"
          borderBottom={BORDER_INNER}
        >
          <Text
            flex="1"
            fontSize="6.8pt"
            color="#4B5563"
            textAlign="left"
          >
            {page.pageLabel ?? ""}
          </Text>
          <Text
            flex="1"
            fontSize="9.5pt"
            fontWeight="700"
            letterSpacing="1pt"
            textAlign="center"
            color="#111827"
          >
            {copy.bills.invoiceHeading}
          </Text>
          <Text
            flex="1"
            fontSize="7pt"
            fontWeight="700"
            letterSpacing="0.4pt"
            textAlign="right"
            color="#374151"
          >
            {copyLabel}
          </Text>
        </Flex>

        {model.hasBrandHeader && (
          <Flex
            direction="column"
            align="center"
            py="7pt"
            px="10pt"
            borderBottom={BORDER_INNER}
            gap="1.5pt"
          >
            {model.companyName && (
              <Text
                fontSize="12.5pt"
                fontWeight="700"
                textAlign="center"
                color="#111827"
              >
                {model.companyName}
              </Text>
            )}
            {model.companyAddress && (
              <Text
                fontSize="7.5pt"
                color="#374151"
                textAlign="center"
                lineHeight="1.3"
                whiteSpace="pre-line"
              >
                {model.companyAddress}
              </Text>
            )}
            {model.companyPhone && (
              <Text
                fontSize="7.5pt"
                color="#374151"
                textAlign="center"
                lineHeight="1.3"
              >
                {`${copy.bills.phoneLabel} ${model.companyPhone}`}
              </Text>
            )}
          </Flex>
        )}

        {model.isDeleted && (
          <Box
            py="4pt"
            px="8pt"
            bg="#FEF2F2"
            borderBottom="0.75pt solid #FECACA"
          >
            <Text fontSize="7.5pt" fontWeight="700" color="#991B1B">
              {copy.bills.deletedBannerTitle}
            </Text>
            <Text fontSize="6.8pt" color="#B91C1C" mt="1pt">
              {copy.bills.deletedBannerDesc}
            </Text>
          </Box>
        )}

        <Flex borderBottom={BORDER_INNER}>
          <Flex
            direction="column"
            w="54%"
            py="6pt"
            px="8pt"
            borderRight={BORDER_INNER}
            gap="1.5pt"
          >
            <Text
              fontSize="6.8pt"
              fontWeight="700"
              textTransform="uppercase"
              letterSpacing="0.5pt"
              color="#6B7280"
            >
              {copy.bills.billToLabel}
            </Text>
            <Text fontSize="9pt" fontWeight="700" color="#111827" mt="1pt">
              {model.customerName}
            </Text>
            {model.customerPhone && (
              <Text fontSize="7.3pt" color="#374151" lineHeight="1.3">
                {`${copy.bills.phoneLabel} ${model.customerPhone}`}
              </Text>
            )}
            {model.customerAddress && (
              <Text
                fontSize="7.3pt"
                color="#374151"
                lineHeight="1.3"
                whiteSpace="pre-line"
              >
                {model.customerAddress}
              </Text>
            )}
          </Flex>

          <Flex direction="column" w="46%" py="6pt" px="8pt" gap="2.5pt">
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="7.3pt" color="#4B5563">
                {copy.bills.invoiceNoLabel}
              </Text>
              <Text
                fontSize="7.8pt"
                fontWeight="700"
                color="#111827"
                textAlign="right"
              >
                {model.billNumber}
              </Text>
            </Flex>
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="7.3pt" color="#4B5563">
                {copy.bills.dateLabel}
              </Text>
              <Text fontSize="7.3pt" color="#111827" textAlign="right">
                {model.formattedBillDate}
              </Text>
            </Flex>
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="7.3pt" color="#4B5563">
                {copy.bills.marketLabel}
              </Text>
              <Text fontSize="7.3pt" color="#111827" textAlign="right">
                {model.marketName}
              </Text>
            </Flex>
          </Flex>
        </Flex>

        <Flex borderBottom={BORDER_INNER}>
          <Flex
            w={COL_WIDTHS.sl}
            py="4.5pt"
            px="4pt"
            borderRight={BORDER_INNER}
            align="center"
            justify="center"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintSl}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.item}
            py="4.5pt"
            px="4pt"
            borderRight={BORDER_INNER}
            align="center"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintItemDesc}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.qty}
            py="4.5pt"
            px="4pt"
            borderRight={BORDER_INNER}
            align="center"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintQty}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.rate}
            py="4.5pt"
            px="4pt"
            borderRight={BORDER_INNER}
            align="center"
            justify="flex-end"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintRateInr}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.disc}
            py="4.5pt"
            px="4pt"
            borderRight={BORDER_INNER}
            align="center"
            justify="flex-end"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintDiscShort}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.amount}
            py="4.5pt"
            px="4pt"
            align="center"
            justify="flex-end"
          >
            <Text fontSize="7.2pt" fontWeight="700" color="#111827">
              {copy.bills.colPrintAmountInr}
            </Text>
          </Flex>
        </Flex>

        {page.rows.map((row) => (
          <Flex key={row.id}>
            <Flex
              w={COL_WIDTHS.sl}
              py="4.5pt"
              px="4pt"
              borderRight={BORDER_INNER}
              align="center"
              justify="center"
            >
              <Text fontSize="7.3pt" color="#374151">
                {row.position}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.item}
              minW="0"
              py="4.5pt"
              px="4pt"
              borderRight={BORDER_INNER}
              align="center"
            >
              <Text
                fontSize="7.5pt"
                fontWeight="700"
                color="#111827"
                overflowWrap="anywhere"
              >
                {row.productName}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.qty}
              py="4.5pt"
              px="4pt"
              borderRight={BORDER_INNER}
              align="center"
            >
              <Text fontSize="7.5pt" color="#111827">
                {row.qtyWithUnit}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.rate}
              py="4.5pt"
              px="4pt"
              borderRight={BORDER_INNER}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="7.5pt" color="#111827">
                {row.rateFormatted}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.disc}
              py="4.5pt"
              px="4pt"
              borderRight={BORDER_INNER}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="7.3pt" color="#374151">
                {row.discountFormatted}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.amount}
              py="4.5pt"
              px="4pt"
              align="center"
              justify="flex-end"
            >
              <Text fontSize="7.5pt" fontWeight="700" color="#111827">
                {row.amountFormatted}
              </Text>
            </Flex>
          </Flex>
        ))}

        <Flex flex="1" minH="16pt">
          <Box w={COL_WIDTHS.sl} borderRight={BORDER_INNER} />
          <Box w={COL_WIDTHS.item} borderRight={BORDER_INNER} />
          <Box w={COL_WIDTHS.qty} borderRight={BORDER_INNER} />
          <Box w={COL_WIDTHS.rate} borderRight={BORDER_INNER} />
          <Box w={COL_WIDTHS.disc} borderRight={BORDER_INNER} />
          <Box w={COL_WIDTHS.amount} />
        </Flex>

        {page.isLastPage && (
          <>
            <Box borderTop={BORDER_INNER}>
              <Flex borderBottom="0.5pt solid #E5E7EB">
                <Flex
                  w="84%"
                  py="4pt"
                  px="6pt"
                  borderRight={BORDER_INNER}
                  align="center"
                  justify="flex-end"
                >
                  <Text fontSize="7.5pt" color="#374151">
                    {copy.bills.subtotalLabel}
                  </Text>
                </Flex>
                <Flex
                  w="16%"
                  py="4pt"
                  px="4pt"
                  align="center"
                  justify="flex-end"
                >
                  <Text fontSize="7.5pt" fontWeight="700" color="#111827">
                    {model.subtotalFormatted}
                  </Text>
                </Flex>
              </Flex>

              {model.hasDiscount && (
                <Flex borderBottom="0.5pt solid #E5E7EB">
                  <Flex
                    w="84%"
                    py="4pt"
                    px="6pt"
                    borderRight={BORDER_INNER}
                    align="center"
                    justify="flex-end"
                  >
                    <Text fontSize="7.5pt" color="#374151">
                      {copy.bills.itemDiscountsLabel}
                    </Text>
                  </Flex>
                  <Flex
                    w="16%"
                    py="4pt"
                    px="4pt"
                    align="center"
                    justify="flex-end"
                  >
                    <Text fontSize="7.5pt" fontWeight="700" color="#111827">
                      {model.totalDiscountFormatted}
                    </Text>
                  </Flex>
                </Flex>
              )}

              <Flex borderBottom={BORDER_INNER}>
                <Flex
                  w="84%"
                  py="4pt"
                  px="6pt"
                  borderRight={BORDER_INNER}
                  align="center"
                  justify="flex-end"
                >
                  <Text fontSize="8.5pt" fontWeight="700" color="#111827">
                    {copy.bills.pdfGrandTotalLabel}
                  </Text>
                </Flex>
                <Flex
                  w="16%"
                  py="4pt"
                  px="4pt"
                  align="center"
                  justify="flex-end"
                >
                  <Text fontSize="8.5pt" fontWeight="700" color="#111827">
                    {model.totalAmountFormatted}
                  </Text>
                </Flex>
              </Flex>
            </Box>

            <Flex
              py="4.5pt"
              px="8pt"
              borderBottom={BORDER_INNER}
              wrap="wrap"
              gap="4pt"
            >
              <Text fontSize="7.2pt" color="#4B5563">
                {copy.bills.amountInWordsLabel}
              </Text>
              <Text fontSize="7.4pt" fontWeight="700" color="#111827">
                {model.amountInWords}
              </Text>
            </Flex>
          </>
        )}

        <Flex
          minH="54pt"
          borderTop={page.isLastPage ? undefined : BORDER_INNER}
        >
          <Flex
            direction="column"
            w="56%"
            py="6pt"
            px="8pt"
            borderRight={BORDER_INNER}
            justify="space-between"
            gap="6pt"
          >
            <Box>
              {model.notes && (
                <>
                  <Text
                    fontSize="6.8pt"
                    fontWeight="700"
                    textTransform="uppercase"
                    letterSpacing="0.5pt"
                    color="#6B7280"
                  >
                    {copy.bills.notesLabel}
                  </Text>
                  <Text
                    fontSize="7.2pt"
                    color="#374151"
                    lineHeight="1.35"
                    mt="1pt"
                    whiteSpace="pre-line"
                  >
                    {model.notes}
                  </Text>
                </>
              )}
            </Box>
            <Flex direction="column" gap="1.5pt">
              {page.continuedLabel && (
                <Text fontSize="7pt" fontWeight="700" color="#374151">
                  {page.continuedLabel}
                </Text>
              )}
              <Text fontSize="7.2pt" color="#4B5563">
                {copy.bills.thankYouNote}
              </Text>
            </Flex>
          </Flex>

          <Flex
            w="44%"
            py="6pt"
            px="8pt"
            justify="flex-end"
            align="flex-end"
          >
            <Flex direction="column" align="flex-end" mt="24pt">
              <Box
                w="96pt"
                borderTop="0.75pt solid #6B7280"
                mb="2pt"
              />
              <Text
                fontSize="7.2pt"
                fontWeight="700"
                color="#374151"
                textAlign="right"
              >
                {copy.bills.authorisedSignatoryLabel}
              </Text>
            </Flex>
          </Flex>
        </Flex>
      </Flex>
    </Box>
  );
}

/**
 * Renders one A5-proportioned Cash Memo copy directly in React,
 * matching `BillPdfCopyPages` in `lib/pdf/bill-pdf.tsx` 1:1.
 */
export function CashMemoSheet({
  model,
  copyLabel,
}: {
  model: BillCashMemoModel;
  copyLabel: string;
}) {
  return (
    <Flex direction="column" gap="6" w="full" maxW="148mm">
      {model.pages.map((page) => (
        <CashMemoSheetPage
          key={`${model.billNumber}-${copyLabel}-p${page.pageNumber}`}
          model={model}
          page={page}
          copyLabel={copyLabel}
        />
      ))}
    </Flex>
  );
}
