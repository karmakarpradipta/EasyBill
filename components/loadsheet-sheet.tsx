"use client";

import { Box, Flex, Stack, Text } from "@chakra-ui/react";
import type { LoadsheetModel } from "@/lib/loadsheet-model";

const OUTER_BORDER_COLOR = { _light: "#000000", _dark: "gray.600" };
const INNER_BORDER_COLOR = { _light: "#000000", _dark: "gray.700" };
const ROW_BORDER_COLOR = { _light: "#000000", _dark: "gray.800" };
const SHEET_BG = { _light: "white", _dark: "gray.900" };
const SHEET_TEXT = { _light: "#000000", _dark: "gray.100" };

const COL_SL_W = "6%";
const COL_PRODUCT_W = "32%";
const COL_BREAKDOWN_W = "38%";
const COL_BILLS_W = "9%";
const COL_AMOUNT_W = "15%";

/**
 * Paper-styled React view of the A4 Delivery Loadsheet matching `LoadsheetPdfDocument`
 * 1:1 with a single continuous outer frame, 5-column breakdown grid, and totals.
 * Adapts smoothly to dark mode on screen while generated PDFs remain black-on-white.
 */
export function LoadsheetSheet({ model }: { model: LoadsheetModel }) {
  const { copy } = model;
  const isBengali = /[\u0980-\u09FF]/.test(copy.loadsheet.printTitle);

  return (
    <Box
      bg={SHEET_BG}
      color={SHEET_TEXT}
      borderWidth="1px"
      borderStyle="solid"
      borderColor={OUTER_BORDER_COLOR}
      w="full"
      maxW="794px"
      mx="auto"
      boxShadow="sm"
      fontSize="13.5px"
      lineHeight="1.35"
    >
      {/* Top title strip inside outer frame */}
      <Flex
        align="center"
        justify="center"
        px="4"
        py="2"
        borderBottomWidth="1px"
        borderBottomStyle="solid"
        borderColor={INNER_BORDER_COLOR}
      >
        <Text
          fontSize="15px"
          fontWeight="700"
          letterSpacing={isBengali ? "0" : "0.08em"}
          textAlign="center"
          color={SHEET_TEXT}
        >
          {copy.loadsheet.printTitle}
        </Text>
      </Flex>

      {/* Two-column metadata & data-only summary strip */}
      <Flex
        direction={{ base: "column", sm: "row" }}
        borderBottomWidth="1px"
        borderBottomStyle="solid"
        borderColor={INNER_BORDER_COLOR}
      >
        <Stack
          w={{ base: "full", sm: "56%" }}
          px="3.5"
          py="2.5"
          gap="1.5"
          borderRightWidth={{ base: "0", sm: "1px" }}
          borderRightStyle="solid"
          borderBottomWidth={{ base: "1px", sm: "0" }}
          borderBottomStyle="solid"
          borderColor={INNER_BORDER_COLOR}
        >
          <Flex justify="space-between" gap="3" align="flex-start">
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT} flexShrink={0}>
              {copy.loadsheet.dateLabel}:
            </Text>
            <Text fontSize="13px" fontWeight="600" color={SHEET_TEXT} textAlign="right">
              {model.formattedDates}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="flex-start">
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT} flexShrink={0}>
              {copy.loadsheet.marketLabel}:
            </Text>
            <Text fontSize="13px" fontWeight="600" color={SHEET_TEXT} textAlign="right">
              {model.marketLabelText}
            </Text>
          </Flex>
          {model.selectedBillsSummary && (
            <Flex justify="space-between" gap="3" align="flex-start">
              <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT} flexShrink={0}>
                {copy.loadsheet.selectedBillsLabel}:
              </Text>
              <Text fontSize="12.5px" color={SHEET_TEXT} textAlign="right">
                {model.selectedBillsSummary}
              </Text>
            </Flex>
          )}
        </Stack>

        <Stack w={{ base: "full", sm: "44%" }} px="3.5" py="2.5" gap="1.5">
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT}>
              {copy.loadsheet.billsCountLabel}:
            </Text>
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT}>
              {model.activeBillsCount}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT}>
              {copy.loadsheet.itemsCountLabel}:
            </Text>
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT}>
              {model.uniqueItemsCount}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="13px" fontWeight="700" color={SHEET_TEXT}>
              {copy.loadsheet.totalAmountLabel}:
            </Text>
            <Text fontSize="13.5px" fontWeight="700" color={SHEET_TEXT}>
              {model.totalBillAmountFormatted}
            </Text>
          </Flex>
        </Stack>
      </Flex>

      {/* 5-Column Calculation Table */}
      <Box overflowX="auto">
        <Box minW="620px">
          {/* Table Header */}
          <Flex
            borderBottomWidth="1px"
            borderBottomStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            fontWeight="700"
            fontSize="13px"
            color={SHEET_TEXT}
          >
            <Box
              w={COL_SL_W}
              px="2"
              py="2"
              borderRightWidth="1px"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              textAlign="center"
            >
              {copy.loadsheet.colPrintSl}
            </Box>
            <Box
              w={COL_PRODUCT_W}
              px="2.5"
              py="2"
              borderRightWidth="1px"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
            >
              {copy.loadsheet.colProduct}
            </Box>
            <Box
              w={COL_BREAKDOWN_W}
              px="2.5"
              py="2"
              borderRightWidth="1px"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
            >
              {copy.loadsheet.colPackBreakdown}
            </Box>
            <Box
              w={COL_BILLS_W}
              px="2"
              py="2"
              borderRightWidth="1px"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              textAlign="center"
            >
              {copy.loadsheet.colBillCount}
            </Box>
            <Box w={COL_AMOUNT_W} px="2.5" py="2" textAlign="right">
              {copy.loadsheet.colAmountInr}
            </Box>
          </Flex>

          {/* Table Rows */}
          {model.rows.length === 0 ? (
            <Box
              px="4"
              py="6"
              textAlign="center"
              borderBottomWidth="1px"
              borderBottomStyle="solid"
              borderColor={INNER_BORDER_COLOR}
            >
              <Text fontSize="13px" color={SHEET_TEXT}>
                {copy.loadsheet.emptyForFilter}
              </Text>
            </Box>
          ) : (
            model.rows.map((row, idx) => {
              const isLast = idx === model.rows.length - 1;
              return (
                <Flex
                  key={row.productId}
                  borderBottomWidth={isLast ? "1px" : "0.5px"}
                  borderBottomStyle="solid"
                  borderColor={isLast ? INNER_BORDER_COLOR : ROW_BORDER_COLOR}
                  fontSize="13px"
                  color={SHEET_TEXT}
                  align="stretch"
                >
                  <Flex
                    w={COL_SL_W}
                    px="2"
                    py="2"
                    borderRightWidth="1px"
                    borderRightStyle="solid"
                    borderColor={INNER_BORDER_COLOR}
                    justify="center"
                    align="center"
                    color={SHEET_TEXT}
                  >
                    {row.position}
                  </Flex>
                  <Flex
                    w={COL_PRODUCT_W}
                    px="2.5"
                    py="2"
                    borderRightWidth="1px"
                    borderRightStyle="solid"
                    borderColor={INNER_BORDER_COLOR}
                    align="center"
                    fontWeight="600"
                  >
                    {row.productName}
                  </Flex>
                  <Flex
                    w={COL_BREAKDOWN_W}
                    px="2.5"
                    py="2"
                    borderRightWidth="1px"
                    borderRightStyle="solid"
                    borderColor={INNER_BORDER_COLOR}
                    align="center"
                    fontWeight="600"
                  >
                    {row.packBreakdown}
                  </Flex>
                  <Flex
                    w={COL_BILLS_W}
                    px="2"
                    py="2"
                    borderRightWidth="1px"
                    borderRightStyle="solid"
                    borderColor={INNER_BORDER_COLOR}
                    justify="center"
                    align="center"
                    color={SHEET_TEXT}
                  >
                    {row.billCount}
                  </Flex>
                  <Flex
                    w={COL_AMOUNT_W}
                    px="2.5"
                    py="2"
                    justify="flex-end"
                    align="center"
                    fontWeight="600"
                  >
                    {row.amountFormatted}
                  </Flex>
                </Flex>
              );
            })
          )}

          {/* Grand Total Row */}
          <Flex
            borderBottomWidth="1px"
            borderBottomStyle="solid"
            borderColor={INNER_BORDER_COLOR}
            fontWeight="700"
            fontSize="14px"
            color={SHEET_TEXT}
          >
            <Box
              w="85%"
              px="2.5"
              py="2"
              borderRightWidth="1px"
              borderRightStyle="solid"
              borderColor={INNER_BORDER_COLOR}
              textAlign="right"
            >
              {copy.loadsheet.grandTotalLabel}
            </Box>
            <Box w={COL_AMOUNT_W} px="2.5" py="2" textAlign="right">
              {model.totalBillAmountFormatted}
            </Box>
          </Flex>
        </Box>
      </Box>

      {/* Amount in Words */}
      <Flex
        wrap="wrap"
        gap="1.5"
        px="3.5"
        py="2.5"
        fontSize="13px"
        color={SHEET_TEXT}
      >
        <Text fontWeight="700" color={SHEET_TEXT}>
          {copy.bills.amountInWordsLabel}
        </Text>
        <Text fontWeight="700" color={SHEET_TEXT}>
          {model.amountInWords}
        </Text>
      </Flex>
    </Box>
  );
}
