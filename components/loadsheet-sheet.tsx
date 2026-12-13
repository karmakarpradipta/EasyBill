"use client";

import { Box, Flex, Stack, Text } from "@chakra-ui/react";
import type { LoadsheetModel } from "@/lib/loadsheet-model";

const OUTER_BORDER = "#1F2937";
const INNER_BORDER = "#D1D5DB";
const ROW_BORDER = "#E5E7EB";

const COL_SL_W = "6%";
const COL_PRODUCT_W = "32%";
const COL_BREAKDOWN_W = "38%";
const COL_BILLS_W = "9%";
const COL_AMOUNT_W = "15%";

/**
 * Paper-styled React view of the A4 Delivery Loadsheet matching `LoadsheetPdfDocument`
 * 1:1 with a single continuous outer frame, 5-column breakdown grid, and totals.
 */
export function LoadsheetSheet({ model }: { model: LoadsheetModel }) {
  const { copy } = model;

  return (
    <Box
      bg="white"
      color="#111827"
      border="1px solid"
      borderColor={OUTER_BORDER}
      w="full"
      maxW="794px"
      mx="auto"
      boxShadow="sm"
      fontSize="13px"
      lineHeight="1.35"
    >
      {/* Top title strip inside outer frame */}
      <Flex
        align="center"
        justify="center"
        px="4"
        py="2"
        borderBottom="1px solid"
        borderColor={INNER_BORDER}
      >
        <Text
          fontSize="14px"
          fontWeight="700"
          letterSpacing="0.08em"
          textAlign="center"
          color="#111827"
        >
          {copy.loadsheet.printTitle}
        </Text>
      </Flex>

      {/* Two-column metadata & data-only summary strip */}
      <Flex
        direction={{ base: "column", sm: "row" }}
        borderBottom="1px solid"
        borderColor={INNER_BORDER}
      >
        <Stack
          w={{ base: "full", sm: "56%" }}
          px="3.5"
          py="2.5"
          gap="1.5"
          borderRight={{ base: "none", sm: "1px solid" }}
          borderBottom={{ base: "1px solid", sm: "none" }}
          borderColor={INNER_BORDER}
        >
          <Flex justify="space-between" gap="3" align="flex-start">
            <Text fontSize="12px" color="#4B5563" flexShrink={0}>
              {copy.loadsheet.dateLabel}:
            </Text>
            <Text fontSize="12px" fontWeight="600" color="#111827" textAlign="right">
              {model.formattedDates}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="flex-start">
            <Text fontSize="12px" color="#4B5563" flexShrink={0}>
              {copy.loadsheet.marketLabel}:
            </Text>
            <Text fontSize="12px" fontWeight="600" color="#111827" textAlign="right">
              {model.marketLabelText}
            </Text>
          </Flex>
          {model.selectedBillsSummary && (
            <Flex justify="space-between" gap="3" align="flex-start">
              <Text fontSize="12px" color="#4B5563" flexShrink={0}>
                {copy.loadsheet.selectedBillsLabel}:
              </Text>
              <Text fontSize="11.5px" color="#374151" textAlign="right">
                {model.selectedBillsSummary}
              </Text>
            </Flex>
          )}
        </Stack>

        <Stack w={{ base: "full", sm: "44%" }} px="3.5" py="2.5" gap="1.5">
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="12px" color="#4B5563">
              {copy.loadsheet.billsCountLabel}:
            </Text>
            <Text fontSize="12.5px" fontWeight="700" color="#111827">
              {model.activeBillsCount}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="12px" color="#4B5563">
              {copy.loadsheet.itemsCountLabel}:
            </Text>
            <Text fontSize="12.5px" fontWeight="700" color="#111827">
              {model.uniqueItemsCount}
            </Text>
          </Flex>
          <Flex justify="space-between" gap="3" align="baseline">
            <Text fontSize="12px" color="#4B5563">
              {copy.loadsheet.totalAmountLabel}:
            </Text>
            <Text fontSize="13px" fontWeight="700" color="#111827">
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
            borderBottom="1px solid"
            borderColor={INNER_BORDER}
            fontWeight="700"
            fontSize="12px"
          >
            <Box
              w={COL_SL_W}
              px="2"
              py="2"
              borderRight="1px solid"
              borderColor={INNER_BORDER}
              textAlign="center"
            >
              {copy.loadsheet.colPrintSl}
            </Box>
            <Box
              w={COL_PRODUCT_W}
              px="2.5"
              py="2"
              borderRight="1px solid"
              borderColor={INNER_BORDER}
            >
              {copy.loadsheet.colProduct}
            </Box>
            <Box
              w={COL_BREAKDOWN_W}
              px="2.5"
              py="2"
              borderRight="1px solid"
              borderColor={INNER_BORDER}
            >
              {copy.loadsheet.colPackBreakdown}
            </Box>
            <Box
              w={COL_BILLS_W}
              px="2"
              py="2"
              borderRight="1px solid"
              borderColor={INNER_BORDER}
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
              borderBottom="1px solid"
              borderColor={INNER_BORDER}
            >
              <Text fontSize="12.5px" color="#4B5563">
                {copy.loadsheet.emptyForFilter}
              </Text>
            </Box>
          ) : (
            model.rows.map((row, idx) => {
              const isLast = idx === model.rows.length - 1;
              return (
                <Flex
                  key={row.productId}
                  borderBottom="1px solid"
                  borderColor={isLast ? INNER_BORDER : ROW_BORDER}
                  fontSize="12.5px"
                  align="stretch"
                >
                  <Flex
                    w={COL_SL_W}
                    px="2"
                    py="2"
                    borderRight="1px solid"
                    borderColor={INNER_BORDER}
                    justify="center"
                    align="center"
                    color="#4B5563"
                  >
                    {row.position}
                  </Flex>
                  <Flex
                    w={COL_PRODUCT_W}
                    px="2.5"
                    py="2"
                    borderRight="1px solid"
                    borderColor={INNER_BORDER}
                    align="center"
                    fontWeight="600"
                  >
                    {row.productName}
                  </Flex>
                  <Flex
                    w={COL_BREAKDOWN_W}
                    px="2.5"
                    py="2"
                    borderRight="1px solid"
                    borderColor={INNER_BORDER}
                    align="center"
                    fontWeight="600"
                  >
                    {row.packBreakdown}
                  </Flex>
                  <Flex
                    w={COL_BILLS_W}
                    px="2"
                    py="2"
                    borderRight="1px solid"
                    borderColor={INNER_BORDER}
                    justify="center"
                    align="center"
                    color="#374151"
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
            borderBottom="1px solid"
            borderColor={INNER_BORDER}
            fontWeight="700"
            fontSize="13px"
          >
            <Box
              w="85%"
              px="2.5"
              py="2"
              borderRight="1px solid"
              borderColor={INNER_BORDER}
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
        fontSize="12px"
      >
        <Text color="#4B5563">{copy.bills.amountInWordsLabel}</Text>
        <Text fontWeight="700" color="#111827">
          {model.amountInWords}
        </Text>
      </Flex>
    </Box>
  );
}
