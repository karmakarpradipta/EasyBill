"use client";

import { Box, Flex, Text } from "@chakra-ui/react";
import type { BillCashMemoModel, CashMemoPageModel } from "@/lib/bill-cash-memo";

const OUTER_BORDER_COLOR = { _light: "#000000", _dark: "gray.600" };
const INNER_BORDER_COLOR = { _light: "#000000", _dark: "gray.700" };
const ROW_BORDER_COLOR = { _light: "#000000", _dark: "gray.800" };
const SHEET_BG = { _light: "white", _dark: "gray.900" };
const SHEET_TEXT = { _light: "#000000", _dark: "gray.100" };
const DELETED_BANNER_BG = { _light: "#F3F4F6", _dark: "gray.800" };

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
 * Adapts to dark mode on screen while `@react-pdf/renderer` PDFs remain black-on-white.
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
  const isBengali = /[\u0980-\u09FF]/.test(copy.bills.invoiceHeading);

  return (
    <Box
      bg={SHEET_BG}
      color={SHEET_TEXT}
      w="full"
      minH={{ base: "auto", md: "210mm" }}
      p="18pt"
      boxShadow="sm"
      borderWidth="1px"
      borderColor="border.muted"
      display="flex"
      flexDirection="column"
      fontSize="8.5pt"
      lineHeight="1.25"
    >
      <Flex
        direction="column"
        flex="1"
        borderWidth="1px"
        borderStyle="solid"
        borderColor={OUTER_BORDER_COLOR}
        minH="full"
      >
        <Flex
          align="center"
          py="5pt"
          px="8pt"
          borderBottomWidth="0.75pt"
          borderBottomStyle="solid"
          borderColor={INNER_BORDER_COLOR}
        >
          <Text
            flex="1"
            fontSize="7.8pt"
            fontWeight="700"
            color={SHEET_TEXT}
            textAlign="left"
          >
            {page.pageLabel ?? ""}
          </Text>
          <Text
            flex="1"
            fontSize="10.5pt"
            fontWeight="700"
            letterSpacing={isBengali ? "0" : "1pt"}
            textAlign="center"
            color={SHEET_TEXT}
          >
            {copy.bills.invoiceHeading}
          </Text>
          <Text
            flex="1"
            fontSize="8pt"
            fontWeight="700"
            letterSpacing={isBengali ? "0" : "0.4pt"}
            textAlign="right"
            color={SHEET_TEXT}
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
            borderBottomWidth="0.75pt"
            borderBottomStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            gap="1.5pt"
          >
            {model.companyName && (
              <Text
                fontSize="13pt"
                fontWeight="700"
                textAlign="center"
                color={SHEET_TEXT}
              >
                {model.companyName}
              </Text>
            )}
            {model.companyAddress && (
              <Text
                fontSize="8.2pt"
                color={SHEET_TEXT}
                textAlign="center"
                lineHeight="1.3"
                whiteSpace="pre-line"
              >
                {model.companyAddress}
              </Text>
            )}
            {model.companyPhone && (
              <Text
                fontSize="8.2pt"
                color={SHEET_TEXT}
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
            bg={DELETED_BANNER_BG}
            borderBottomWidth="0.75pt"
            borderBottomStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          >
            <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.deletedBannerTitle}
            </Text>
            <Text fontSize="7.8pt" color={SHEET_TEXT} mt="1pt">
              {copy.bills.deletedBannerDesc}
            </Text>
          </Box>
        )}

        <Flex
          borderBottomWidth="0.75pt"
          borderBottomStyle="solid"
          borderColor={INNER_BORDER_COLOR}
        >
          <Flex
            direction="column"
            w="54%"
            py="6pt"
            px="8pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            gap="1.5pt"
          >
            <Flex align="baseline" gap="4pt" minW="0">
              <Text
                fontSize="8.2pt"
                fontWeight="700"
                flexShrink={0}
                letterSpacing={isBengali ? "0" : "0.2pt"}
                color={SHEET_TEXT}
              >
                {copy.bills.billToLabel}
              </Text>
              <Text
                fontSize="9.5pt"
                fontWeight="700"
                color={SHEET_TEXT}
                flex="1"
                minW="0"
              >
                {model.customerName}
              </Text>
            </Flex>
            {model.customerPhone && (
              <Text fontSize="8.2pt" color={SHEET_TEXT} lineHeight="1.3">
                {`${copy.bills.phoneLabel} ${model.customerPhone}`}
              </Text>
            )}
            {model.customerAddress && (
              <Text
                fontSize="8.2pt"
                color={SHEET_TEXT}
                lineHeight="1.3"
                whiteSpace="pre-line"
              >
                {model.customerAddress}
              </Text>
            )}
          </Flex>

          <Flex direction="column" w="46%" py="6pt" px="8pt" gap="2.5pt">
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
                {copy.bills.invoiceNoLabel}
              </Text>
              <Text
                fontSize="8.5pt"
                fontWeight="700"
                color={SHEET_TEXT}
                textAlign="right"
              >
                {model.billNumber}
              </Text>
            </Flex>
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
                {copy.bills.dateLabel}
              </Text>
              <Text fontSize="8.2pt" color={SHEET_TEXT} textAlign="right">
                {model.formattedDeliveryDate}
              </Text>
            </Flex>
            <Flex justify="space-between" align="flex-start" gap="6pt">
              <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
                {copy.bills.marketLabel}
              </Text>
              <Text fontSize="8.2pt" color={SHEET_TEXT} textAlign="right">
                {model.marketName}
              </Text>
            </Flex>
          </Flex>
        </Flex>

        <Flex
          borderBottomWidth="0.75pt"
          borderBottomStyle="solid"
          borderColor={INNER_BORDER_COLOR}
        >
          <Flex
            w={COL_WIDTHS.sl}
            py="4.5pt"
            px="4pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            align="center"
            justify="center"
          >
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.colPrintSl}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.item}
            py="4.5pt"
            px="4pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            align="center"
          >
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.colPrintItemDesc}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.qty}
            py="4.5pt"
            px="4pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            align="center"
          >
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.colPrintQty}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.rate}
            py="4.5pt"
            px="4pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            align="center"
            justify="flex-end"
          >
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.colPrintRateInr}
            </Text>
          </Flex>
          <Flex
            w={COL_WIDTHS.disc}
            py="4.5pt"
            px="4pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            align="center"
            justify="flex-end"
          >
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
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
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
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
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
              justify="center"
            >
              <Text fontSize="8.2pt" color={SHEET_TEXT}>
                {row.position}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.item}
              minW="0"
              py="4.5pt"
              px="4pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
            >
              <Text
                fontSize="8.3pt"
                fontWeight="700"
                color={SHEET_TEXT}
                overflowWrap="anywhere"
              >
                {row.productName}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.qty}
              py="4.5pt"
              px="4pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
            >
              <Text fontSize="8.3pt" color={SHEET_TEXT}>
                {row.qtyWithUnit}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.rate}
              py="4.5pt"
              px="4pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="8.3pt" color={SHEET_TEXT}>
                {row.rateFormatted}
              </Text>
            </Flex>
            <Flex
              w={COL_WIDTHS.disc}
              py="4.5pt"
              px="4pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="8.2pt" color={SHEET_TEXT}>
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
              <Text fontSize="8.3pt" fontWeight="700" color={SHEET_TEXT}>
                {row.amountFormatted}
              </Text>
            </Flex>
          </Flex>
        ))}

        <Flex flex="1" minH="16pt">
          <Box
            w={COL_WIDTHS.sl}
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          />
          <Box
            w={COL_WIDTHS.item}
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          />
          <Box
            w={COL_WIDTHS.qty}
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          />
          <Box
            w={COL_WIDTHS.rate}
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          />
          <Box
            w={COL_WIDTHS.disc}
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          />
          <Box w={COL_WIDTHS.amount} />
        </Flex>

        <Box
          borderTopWidth="0.75pt"
          borderTopStyle="solid"
          borderColor={INNER_BORDER_COLOR}
        >
          <Flex
            borderBottomWidth="0.5pt"
            borderBottomStyle="solid"
            borderColor={ROW_BORDER_COLOR}
          >
            <Flex
              w="84%"
              py="4pt"
              px="6pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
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
              <Text fontSize="8.3pt" fontWeight="700" color={SHEET_TEXT}>
                {page.isLastPage ? model.subtotalFormatted : "\u00A0"}
              </Text>
            </Flex>
          </Flex>

          {model.hasDiscount && (
            <Flex
              borderBottomWidth="0.5pt"
              borderBottomStyle="solid"
              borderColor={ROW_BORDER_COLOR}
            >
              <Flex
                w="84%"
                py="4pt"
                px="6pt"
                borderRightWidth="0.75pt"
                borderRightStyle="solid"
                borderColor={INNER_BORDER_COLOR}
                align="center"
                justify="flex-end"
              >
                <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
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
                <Text fontSize="8.3pt" fontWeight="700" color={SHEET_TEXT}>
                  {page.isLastPage ? model.totalDiscountFormatted : "\u00A0"}
                </Text>
              </Flex>
            </Flex>
          )}

          <Flex
            borderBottomWidth="0.75pt"
            borderBottomStyle="solid"
            borderColor={INNER_BORDER_COLOR}
          >
            <Flex
              w="84%"
              py="4pt"
              px="6pt"
              borderRightWidth="0.75pt"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              align="center"
              justify="flex-end"
            >
              <Text fontSize="9.5pt" fontWeight="700" color={SHEET_TEXT}>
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
              <Text fontSize="9.5pt" fontWeight="700" color={SHEET_TEXT}>
                {page.isLastPage ? model.totalAmountFormatted : "\u00A0"}
              </Text>
            </Flex>
          </Flex>
        </Box>

        <Flex
          py="4.5pt"
          px="8pt"
          borderBottomWidth="0.75pt"
          borderBottomStyle="solid"
          borderColor={INNER_BORDER_COLOR}
          wrap="wrap"
          gap="4pt"
        >
          <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
            {copy.bills.amountInWordsLabel}
          </Text>
          <Text fontSize="8.2pt" fontWeight="700" color={SHEET_TEXT}>
            {page.isLastPage ? model.amountInWords : "\u00A0"}
          </Text>
        </Flex>

        <Flex minH="54pt">
          <Flex
            direction="column"
            w="56%"
            py="6pt"
            px="8pt"
            borderRightWidth="0.75pt"
            borderRightStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            justify="space-between"
            gap="6pt"
          >
            <Box>
              {model.notes && (
                <>
                  <Text
                    fontSize="8pt"
                    fontWeight="700"
                    textTransform="uppercase"
                    letterSpacing={isBengali ? "0" : "0.5pt"}
                    color={SHEET_TEXT}
                  >
                    {copy.bills.notesLabel}
                  </Text>
                  <Text
                    fontSize="8pt"
                    color={SHEET_TEXT}
                    lineHeight="1.35"
                    mt="1pt"
                    whiteSpace="pre-line"
                  >
                    {model.notes}
                  </Text>
                </>
              )}
            </Box>
            <Text fontSize="8pt" fontWeight="700" color={SHEET_TEXT}>
              {copy.bills.thankYouNote}
            </Text>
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
                borderTopWidth="0.75pt"
                borderTopStyle="solid"
                borderColor={INNER_BORDER_COLOR}
                mb="2pt"
              />
              <Text
                fontSize="8pt"
                fontWeight="700"
                color={SHEET_TEXT}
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
    <Box w="full" maxW="148mm" overflowX="auto">
      <Flex direction="column" gap="6" w="full" minW="420px">
        {model.pages.map((page) => (
          <CashMemoSheetPage
            key={`${model.billNumber}-${copyLabel}-p${page.pageNumber}`}
            model={model}
            page={page}
            copyLabel={copyLabel}
          />
        ))}
      </Flex>
    </Box>
  );
}
