"use client";

import { memo, useCallback, useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  type Control,
  Controller,
  type FieldArrayWithId,
  type FieldErrors,
  useFieldArray,
  useForm,
  useWatch,
} from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Box,
  Button,
  Card,
  createListCollection,
  Field,
  Group,
  Heading,
  HStack,
  IconButton,
  NumberInput,
  Portal,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { Trash2 } from "lucide-react";
import { createBill, updateBill } from "@/server/bills";
import type {
  BillCustomerOption,
  BillDetail,
  BillFormOptions,
  BillProductOption,
} from "@/lib/bill-form-data";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
} from "@/lib/i18n";
import {
  calculateBillLine,
  calculateBillTotals,
  type DiscountType,
  formatInr,
  formatQuantity,
  parseDecimalInput,
} from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { SingleDatePicker } from "@/components/ui/date-picker";
import {
  SearchableCombobox,
  type SearchableComboboxItem,
} from "@/components/ui/searchable-combobox";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

interface BillLineFormValue {
  productId: string;
  legacyBillItemId?: string;
  legacyProductLabel?: string;
  legacyUnitLabel?: string;
  packUnitId: string;
  quantity: string;
  rate: string;
  discountType: DiscountType;
  discountValue: string;
}

interface BillFormValues {
  billDate: string;
  customerId: string;
  notes: string;
  items: BillLineFormValue[];
}

const BASE_UNIT_COMBOBOX_VALUE = "__base__";

function buildEmptyLine(): BillLineFormValue {
  return {
    productId: "",
    packUnitId: "",
    quantity: "1",
    rate: "0.00",
    discountType: "flat",
    discountValue: "0",
  };
}

function isEmptyBillRow(
  row: Partial<BillLineFormValue> | undefined,
): boolean {
  return !row?.productId && !row?.legacyBillItemId;
}

function computeBillRowLines(
  rows: BillLineFormValue[],
  productMap: Map<string, BillProductOption>,
) {
  return rows.map((row, index) => {
    if (index === rows.length - 1 && isEmptyBillRow(row)) {
      return null;
    }
    const product = productMap.get(row.productId);
    const allowDecimalQuantity = row.packUnitId
      ? true
      : (product?.baseUnitAllowDecimal ?? true);
    return calculateBillLine({
      quantity: row.quantity ?? "",
      rate: row.rate ?? "",
      discountType: row.discountType ?? "none",
      discountValue: row.discountValue ?? "0",
      allowDecimalQuantity,
    });
  });
}

function focusBillCellInput(selector: string, selectAll = false) {
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(selector);
    target?.focus();
    if (selectAll && target instanceof HTMLInputElement) {
      target.select();
    }
  });
}

const BillTotalsCard = memo(function BillTotalsCard({
  control,
  productMap,
}: {
  control: Control<BillFormValues>;
  productMap: Map<string, BillProductOption>;
}) {
  const { t } = useLanguage();
  const rawWatchedItems = useWatch({ control, name: "items" });

  const totals = useMemo(() => {
    const watched = rawWatchedItems ?? [];
    const valid = computeBillRowLines(watched, productMap).filter(
      (line): line is NonNullable<typeof line> => line !== null,
    );
    return calculateBillTotals(valid);
  }, [productMap, rawWatchedItems]);

  return (
    <Card.Root variant="outline" bg="bg.panel">
      <Card.Body>
        <Stack gap="2">
          <HStack justify="space-between" gap="3">
            <Text textStyle="sm" color="fg.muted">
              {t.bills.subtotalLabel}
            </Text>
            <Text textStyle="sm" fontWeight="medium">
              {formatInr(totals.subtotal)}
            </Text>
          </HStack>
          {Number(totals.totalDiscount) > 0 && (
            <HStack justify="space-between" gap="3">
              <Text textStyle="sm" color="fg.muted">
                {t.bills.itemDiscountsLabel}
              </Text>
              <Text textStyle="sm" fontWeight="medium" color="fg.success">
                -{formatInr(totals.totalDiscount)}
              </Text>
            </HStack>
          )}
          <Box borderTopWidth="1px" borderColor="border" pt="2">
            <HStack justify="space-between" gap="3">
              <Text textStyle="xl" fontWeight="semibold">
                {t.bills.grandTotalLabel}
              </Text>
              <Text textStyle="xl" fontWeight="bold">
                {formatInr(totals.totalAmount)}
              </Text>
            </HStack>
          </Box>
        </Stack>
      </Card.Body>
    </Card.Root>
  );
});

const BillLineRow = memo(function BillLineRow({
  index,
  fieldsCount,
  control,
  productMap,
  baseProductItems,
  trashedProductIds,
  trashedPackUnitIds,
  discountCollection,
  missingProducts,
  rowError,
  onProductChange,
  onPackUnitChange,
  onRemove,
}: {
  index: number;
  fieldsCount: number;
  control: Control<BillFormValues>;
  productMap: Map<string, BillProductOption>;
  baseProductItems: SearchableComboboxItem[];
  trashedProductIds: Set<string>;
  trashedPackUnitIds: Set<string>;
  discountCollection: ReturnType<
    typeof createListCollection<{
      value: string;
      label: string;
      menuLabel: string;
    }>
  >;
  missingProducts: boolean;
  rowError: FieldErrors<BillFormValues>["items"] extends
    | (infer E)[]
    | undefined
    ? E | undefined
    : unknown;
  onProductChange: (index: number, nextProductId: string) => void;
  onPackUnitChange: (index: number, nextPackUnitId: string) => void;
  onRemove: (index: number) => void;
}) {
  const { language, t } = useLanguage();
  const currentRow = useWatch({ control, name: `items.${index}` });

  const selectedProduct = productMap.get(currentRow?.productId ?? "");
  const legacyValue =
    !currentRow?.productId && currentRow?.legacyBillItemId
      ? `__legacy__:${currentRow.legacyBillItemId}`
      : "";
  const legacyProductLabel = currentRow?.legacyProductLabel;

  const availableProductItems = useMemo<SearchableComboboxItem[]>(() => {
    if (legacyValue && legacyProductLabel) {
      return [
        {
          value: legacyValue,
          label: `${legacyProductLabel} (${t.bills.deletedSnapshotBadge})`,
          keywords: null,
        },
        ...baseProductItems,
      ];
    }
    if (
      selectedProduct &&
      !baseProductItems.some((p) => p.value === selectedProduct.id)
    ) {
      return [
        {
          value: selectedProduct.id,
          label: trashedProductIds.has(selectedProduct.id)
            ? `${getLocalizedName(
                selectedProduct.name,
                selectedProduct.nameBn,
                language,
              )} (${t.bills.deletedSnapshotBadge})`
            : getLocalizedName(
                selectedProduct.name,
                selectedProduct.nameBn,
                language,
              ),
          keywords: getAlternateNameKeyword(
            selectedProduct.name,
            selectedProduct.nameBn,
            language,
          ),
        },
        ...baseProductItems,
      ];
    }
    return baseProductItems;
  }, [
    baseProductItems,
    language,
    legacyProductLabel,
    legacyValue,
    selectedProduct,
    t.bills.deletedSnapshotBadge,
    trashedProductIds,
  ]);

  const unitItems = useMemo<SearchableComboboxItem[]>(() => {
    if (!selectedProduct) return [];
    return [
      {
        value: BASE_UNIT_COMBOBOX_VALUE,
        label: `${getLocalizedName(
          selectedProduct.baseUnitName,
          selectedProduct.baseUnitNameBn,
          language,
        )} (${t.bills.baseUnitBadge})`,
        keywords: getAlternateNameKeyword(
          selectedProduct.baseUnitName,
          selectedProduct.baseUnitNameBn,
          language,
        ),
      },
      ...selectedProduct.packUnits.map((pack) => {
        const packLabel = getLocalizedName(pack.name, pack.nameBn, language);
        return {
          value: pack.id,
          label: trashedPackUnitIds.has(pack.id)
            ? `${packLabel} (${t.bills.deletedSnapshotBadge})`
            : packLabel,
          keywords: getAlternateNameKeyword(pack.name, pack.nameBn, language),
        };
      }),
    ];
  }, [
    language,
    selectedProduct,
    t.bills.baseUnitBadge,
    t.bills.deletedSnapshotBadge,
    trashedPackUnitIds,
  ]);

  const isTrailingEmptyRow =
    index === fieldsCount - 1 && isEmptyBillRow(currentRow);
  const discountType: "flat" | "percent" =
    currentRow?.discountType === "percent" ? "percent" : "flat";
  const allowDecimalQuantity = currentRow?.packUnitId
    ? true
    : (selectedProduct?.baseUnitAllowDecimal ?? true);
  const lineCalc = isTrailingEmptyRow
    ? null
    : calculateBillLine({
        quantity: currentRow?.quantity ?? "",
        rate: currentRow?.rate ?? "",
        discountType: currentRow?.discountType ?? "none",
        discountValue: currentRow?.discountValue ?? "0",
        allowDecimalQuantity,
      });

  const qtyInvalid =
    currentRow?.quantity !== undefined &&
    parseDecimalInput(currentRow.quantity, {
      scale: allowDecimalQuantity ? 3 : 0,
      maxIntegerDigits: 11,
      allowZero: false,
    }) === null;
  const parsedRate =
    currentRow?.rate !== undefined
      ? parseDecimalInput(currentRow.rate, {
          scale: 2,
          maxIntegerDigits: 12,
          allowZero: true,
        })
      : null;
  const rateInvalid = currentRow?.rate !== undefined && parsedRate === null;
  const parsedDiscount = parseDecimalInput(currentRow?.discountValue || "0", {
    scale: 2,
    maxIntegerDigits: discountType === "percent" ? 3 : 12,
    allowZero: true,
  });
  const discountValueInvalid =
    parsedDiscount === null ||
    (discountType === "percent" && Number(parsedDiscount) > 100) ||
    (discountType === "flat" &&
      parsedRate !== null &&
      Number(parsedDiscount) > Number(parsedRate));

  return (
    <Table.Row verticalAlign="top">
      <Table.Cell
        data-bill-item-product={index}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          const handledByCombobox = e.defaultPrevented;
          const isExpanded =
            e.target instanceof HTMLElement &&
            e.target.getAttribute("aria-expanded") === "true";
          e.preventDefault();
          if (!handledByCombobox && !isExpanded) {
            const hasSelectedProduct = Boolean(selectedProduct || legacyValue);
            if (hasSelectedProduct) {
              focusBillCellInput(`[data-bill-item-unit="${index}"] input`);
            }
          }
        }}
      >
        <SearchableCombobox
          size="md"
          items={availableProductItems}
          value={legacyValue || (currentRow?.productId ?? "")}
          onValueChange={(nextProductId) => {
            if (nextProductId.startsWith("__legacy__:")) return;
            onProductChange(index, nextProductId);
          }}
          placeholder={t.bills.selectProduct}
          emptyLabel={t.bills.noProductsFound}
          disabled={missingProducts}
          invalid={Boolean(
            rowError && !currentRow?.productId && !currentRow?.legacyBillItemId,
          )}
          ariaLabel={t.bills.colProduct}
        />
      </Table.Cell>

      <Table.Cell
        data-bill-item-unit={index}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          const handledByCombobox = e.defaultPrevented;
          const isExpanded =
            e.target instanceof HTMLElement &&
            e.target.getAttribute("aria-expanded") === "true";
          e.preventDefault();
          if (!handledByCombobox && !isExpanded) {
            focusBillCellInput(`[data-bill-item-qty="${index}"] input`, true);
          }
        }}
      >
        <SearchableCombobox
          size="md"
          items={
            legacyValue && currentRow?.legacyUnitLabel
              ? [
                  {
                    value: "__legacy_unit__",
                    label: currentRow.legacyUnitLabel,
                  },
                ]
              : unitItems
          }
          value={
            legacyValue
              ? "__legacy_unit__"
              : selectedProduct
                ? currentRow?.packUnitId || BASE_UNIT_COMBOBOX_VALUE
                : ""
          }
          onValueChange={(nextUnitId) => {
            if (nextUnitId === "__legacy_unit__") return;
            onPackUnitChange(
              index,
              nextUnitId === BASE_UNIT_COMBOBOX_VALUE ? "" : nextUnitId,
            );
          }}
          placeholder={t.bills.baseUnitBadge}
          emptyLabel={t.products.noUnitsFound}
          clearable={false}
          disabled={!selectedProduct}
          ariaLabel={t.bills.colUnit}
        />
      </Table.Cell>

      <Table.Cell
        data-bill-item-qty={index}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          focusBillCellInput(`[data-bill-item-rate="${index}"] input`, true);
        }}
      >
        <BillNumberInput
          name={`items.${index}.quantity`}
          control={control}
          min={allowDecimalQuantity ? 0 : 1}
          inputMode={allowDecimalQuantity ? "decimal" : "numeric"}
          invalid={qtyInvalid}
          ariaLabel={t.bills.colQty}
        />
      </Table.Cell>

      <Table.Cell
        data-bill-item-rate={index}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          focusBillCellInput(
            `[data-bill-item-discount="${index}"] input`,
            true,
          );
        }}
      >
        <BillNumberInput
          name={`items.${index}.rate`}
          control={control}
          min={0}
          inputMode="decimal"
          invalid={rateInvalid}
          ariaLabel={t.bills.colRate}
        />
      </Table.Cell>

      <Table.Cell data-bill-item-discount={index}>
        <Controller
          name={`items.${index}.discountValue`}
          control={control}
          render={({ field: discountValField }) => (
            <Controller
              name={`items.${index}.discountType`}
              control={control}
              render={({ field: discountTypeField }) => {
                const effectiveType =
                  discountTypeField.value === "percent" ? "percent" : "flat";
                return (
                  <Group attached w="full">
                    <NumberInput.Root
                      size="md"
                      flex="1"
                      minW="0"
                      value={discountValField.value ?? ""}
                      min={0}
                      max={effectiveType === "percent" ? 100 : undefined}
                      step={1}
                      inputMode="decimal"
                      invalid={discountValueInvalid}
                      onValueChange={(details) =>
                        discountValField.onChange(details.value)
                      }
                      onFocusChange={(details) => {
                        if (!details.focused) {
                          discountValField.onBlur();
                        }
                      }}
                    >
                      <NumberInput.Input
                        aria-label={t.bills.colDiscountValue}
                        borderEndRadius="0"
                        placeholder="0"
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          if (index + 1 < fieldsCount) {
                            focusBillCellInput(
                              `[data-bill-item-product="${index + 1}"] input`,
                            );
                          }
                        }}
                      />
                    </NumberInput.Root>

                    <Select.Root
                      collection={discountCollection}
                      size="md"
                      w="14"
                      flexShrink={0}
                      positioning={{
                        placement: "bottom-end",
                        sameWidth: false,
                      }}
                      value={[effectiveType]}
                      onValueChange={(details) => {
                        const nextType = details.value[0] as
                          | "flat"
                          | "percent"
                          | undefined;
                        if (nextType) {
                          discountTypeField.onChange(nextType);
                        }
                      }}
                    >
                      <Select.HiddenSelect />
                      <Select.Control>
                        <Select.Trigger
                          borderStartRadius="0"
                          borderStartWidth="0"
                          bg="bg.subtle"
                          px="2"
                          aria-label={t.bills.colDiscountType}
                        >
                          <Select.ValueText fontWeight="semibold">
                            {effectiveType === "percent" ? "%" : "₹"}
                          </Select.ValueText>
                        </Select.Trigger>
                        <Select.IndicatorGroup pe="1.5">
                          <Select.Indicator />
                        </Select.IndicatorGroup>
                      </Select.Control>
                      <Portal>
                        <Select.Positioner>
                          <Select.Content
                            minW="36"
                            bg={{ _light: "white", _dark: "gray.900" }}
                            borderWidth="1px"
                            borderColor="border"
                            shadow="lg"
                          >
                            {discountCollection.items.map((item) => (
                              <Select.Item key={item.value} item={item}>
                                <Select.ItemText>
                                  {item.menuLabel}
                                </Select.ItemText>
                                <Select.ItemIndicator />
                              </Select.Item>
                            ))}
                          </Select.Content>
                        </Select.Positioner>
                      </Portal>
                    </Select.Root>
                  </Group>
                );
              }}
            />
          )}
        />
      </Table.Cell>

      <Table.Cell pe="1.5" textAlign="end">
        <Stack gap="0" minH="10" justify="center" align="end">
          <Text
            textStyle="sm"
            fontWeight="semibold"
            color={
              isTrailingEmptyRow ? "fg.muted" : lineCalc ? "fg" : "fg.error"
            }
            whiteSpace="nowrap"
          >
            {lineCalc ? formatInr(lineCalc.amount) : "—"}
          </Text>
          {lineCalc && Number(lineCalc.discountAmount) > 0 && (
            <Text textStyle="xs" color="fg.muted" whiteSpace="nowrap">
              -{formatInr(lineCalc.discountAmount)}
            </Text>
          )}
        </Stack>
      </Table.Cell>

      <Table.Cell ps="1.5" textAlign="end">
        <Tooltip content={t.bills.removeItem} disabled={isTrailingEmptyRow}>
          <IconButton
            type="button"
            variant="ghost"
            size="md"
            colorPalette="red"
            aria-label={t.bills.removeItem}
            disabled={isTrailingEmptyRow}
            onClick={() => onRemove(index)}
          >
            <Trash2 size={16} />
          </IconButton>
        </Tooltip>
      </Table.Cell>
    </Table.Row>
  );
});

/**
 * Controlled Chakra UI `NumberInput` wired to `react-hook-form` for numeric
 * bill line-item cells (`quantity` and `rate`).
 */
function BillNumberInput({
  name,
  control,
  min,
  max,
  inputMode = "decimal",
  disabled = false,
  invalid = false,
  ariaLabel,
}: {
  name: `items.${number}.${"quantity" | "rate"}`;
  control: Control<BillFormValues>;
  min?: number;
  max?: number;
  inputMode?: "numeric" | "decimal";
  disabled?: boolean;
  invalid?: boolean;
  ariaLabel: string;
}) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <NumberInput.Root
          size="md"
          value={field.value ?? ""}
          min={min}
          max={max}
          step={1}
          inputMode={inputMode}
          disabled={disabled}
          invalid={invalid}
          onValueChange={(details) => field.onChange(details.value)}
          onFocusChange={(details) => {
            if (!details.focused) {
              field.onBlur();
            }
          }}
        >
          <NumberInput.Control />
          <NumberInput.Input aria-label={ariaLabel} />
        </NumberInput.Root>
      )}
    />
  );
}

export function BillForm({
  options,
  existingBill,
}: {
  options: BillFormOptions;
  existingBill?: BillDetail;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const isEdit = Boolean(existingBill);

  const [marketFilter, setMarketFilter] = useState(
    existingBill?.marketId ?? "",
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  const selectableCustomers = useMemo(() => {
    const filtered = marketFilter
      ? options.customers.filter((c) => c.marketId === marketFilter)
      : options.customers;
    if (
      existingBill &&
      (!marketFilter || marketFilter === existingBill.marketId) &&
      !filtered.some((c) => c.id === existingBill.customerId)
    ) {
      const current: BillCustomerOption =
        options.customers.find((c) => c.id === existingBill.customerId) ?? {
          id: existingBill.customerId,
          name: existingBill.customerName,
          nameBn: existingBill.customerNameBn,
          marketId: existingBill.marketId,
          marketName: existingBill.marketName,
          marketNameBn: existingBill.marketNameBn,
        };
      return [current, ...filtered];
    }
    return filtered;
  }, [existingBill, marketFilter, options.customers]);

  const { productMap, trashedProductIds, trashedPackUnitIds } = useMemo(() => {
    const map = new Map<string, BillProductOption>(
      options.products.map((p) => [p.id, { ...p, packUnits: [...p.packUnits] }]),
    );
    const trashedProducts = new Set<string>();
    const trashedPacks = new Set<string>();

    if (existingBill) {
      for (const item of existingBill.items) {
        if (!item.productId) continue;
        const existingProduct = map.get(item.productId);
        if (!existingProduct) {
          trashedProducts.add(item.productId);
          if (item.packUnitId) trashedPacks.add(item.packUnitId);
          map.set(item.productId, {
            id: item.productId,
            name: item.productName,
            nameBn: item.productNameBn,
            baseUnitName: item.baseUnitName ?? item.unitName,
            baseUnitNameBn: item.baseUnitNameBn ?? item.unitNameBn,
            baseUnitSymbol: item.baseUnitSymbol,
            baseUnitAllowDecimal: true,
            defaultRate: item.rate,
            packUnits: item.packUnitId
              ? [
                  {
                    id: item.packUnitId,
                    productId: item.productId,
                    name: item.unitName,
                    nameBn: item.unitNameBn,
                    quantityInBase: "1",
                    rate: item.rate,
                  },
                ]
              : [],
          });
        } else if (
          item.packUnitId &&
          !existingProduct.packUnits.some((p) => p.id === item.packUnitId)
        ) {
          trashedPacks.add(item.packUnitId);
          existingProduct.packUnits.push({
            id: item.packUnitId,
            productId: item.productId,
            name: item.unitName,
            nameBn: item.unitNameBn,
            quantityInBase: "1",
            rate: item.rate,
          });
        }
      }
    }

    return {
      productMap: map,
      trashedProductIds: trashedProducts,
      trashedPackUnitIds: trashedPacks,
    };
  }, [existingBill, options.products]);

  const marketItems = useMemo<SearchableComboboxItem[]>(
    () =>
      options.markets.map((market) => {
        const displayName = getLocalizedName(
          market.name,
          market.nameBn,
          language,
        );
        return {
          value: market.id,
          label: displayName,
          keywords: getAlternateNameKeyword(
            market.name,
            market.nameBn,
            language,
          ),
        };
      }),
    [language, options.markets],
  );

  const customerItems = useMemo<SearchableComboboxItem[]>(
    () =>
      selectableCustomers.map((customer) => {
        const displayCustomer = getLocalizedName(
          customer.name,
          customer.nameBn,
          language,
        );
        const displayMarket = getLocalizedName(
          customer.marketName,
          customer.marketNameBn,
          language,
        );
        const keywords = [
          getAlternateNameKeyword(customer.name, customer.nameBn, language),
          getAlternateNameKeyword(
            customer.marketName,
            customer.marketNameBn,
            language,
          ),
        ]
          .filter(Boolean)
          .join(" ");
        return {
          value: customer.id,
          label: `${displayCustomer} (${displayMarket})`,
          keywords: keywords || null,
        };
      }),
    [language, selectableCustomers],
  );

  const baseProductItems = useMemo<SearchableComboboxItem[]>(
    () =>
      options.products.map((product) => ({
        value: product.id,
        label: getLocalizedName(product.name, product.nameBn, language),
        keywords: getAlternateNameKeyword(
          product.name,
          product.nameBn,
          language,
        ),
      })),
    [language, options.products],
  );

  const discountCollection = useMemo(
    () =>
      createListCollection({
        items: [
          {
            value: "flat",
            label: "₹",
            menuLabel: t.bills.discountFlat,
          },
          {
            value: "percent",
            label: "%",
            menuLabel: t.bills.discountPercent,
          },
        ],
      }),
    [t.bills.discountFlat, t.bills.discountPercent],
  );

  const schema = useMemo(
    () =>
      z.object({
        billDate: z.string().min(1, t.validation.billDateRequired),
        customerId: z.string().min(1, t.validation.billCustomerRequired),
        notes: z.string().trim().max(500, t.validation.billNotesMax),
        items: z
          .array(
            z.object({
              productId: z.string(),
              legacyBillItemId: z.string().optional(),
              legacyProductLabel: z.string().optional(),
              legacyUnitLabel: z.string().optional(),
              packUnitId: z.string(),
              quantity: z.string(),
              rate: z.string(),
              discountType: z.enum(["none", "flat", "percent"]),
              discountValue: z.string(),
            }),
          )
          .superRefine((items, ctx) => {
            if (!items.some((row) => !isEmptyBillRow(row))) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: t.validation.billItemsRequired,
              });
              return;
            }
            items.forEach((row, idx) => {
              if (idx < items.length - 1 && isEmptyBillRow(row)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: t.bills.invalidItemsNotice,
                  path: [idx],
                });
              }
            });
          }),
      }),
    [t.bills.invalidItemsNotice, t.validation],
  );

  const initialValues: BillFormValues = existingBill
    ? {
        billDate: existingBill.billDate,
        customerId: existingBill.customerId,
        notes: existingBill.notes ?? "",
        items: [
          ...existingBill.items.map((item) => ({
            productId: item.productId ?? "",
            legacyBillItemId: item.productId ? undefined : item.id,
            legacyProductLabel: item.productId
              ? undefined
              : getLocalizedName(item.productName, item.productNameBn, language),
            legacyUnitLabel: item.productId
              ? undefined
              : getLocalizedName(item.unitName, item.unitNameBn, language),
            packUnitId: item.packUnitId ?? "",
            quantity: formatQuantity(item.quantity),
            rate: item.rate,
            discountType:
              item.discountType === "none" ? "flat" : item.discountType,
            discountValue:
              item.discountType === "none" ? "0" : item.discountValue,
          })),
          buildEmptyLine(),
        ],
      }
    : {
        billDate: options.todayDate,
        customerId: "",
        notes: "",
        items: [buildEmptyLine()],
      };

  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BillFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const handleProductChange = useCallback(
    (index: number, nextProductId: string) => {
      setFormError(null);
      const product = productMap.get(nextProductId);
      setValue(`items.${index}.productId`, nextProductId, {
        shouldValidate: true,
      });
      setValue(`items.${index}.legacyBillItemId`, undefined);
      setValue(`items.${index}.legacyProductLabel`, undefined);
      setValue(`items.${index}.legacyUnitLabel`, undefined);
      setValue(`items.${index}.packUnitId`, "");
      setValue(`items.${index}.rate`, product?.defaultRate ?? "0.00");
      if (product && !product.baseUnitAllowDecimal) {
        const currentQty = getValues(`items.${index}.quantity`) ?? "1";
        if (currentQty.includes(".")) {
          setValue(`items.${index}.quantity`, "1");
        }
      }
      if (nextProductId) {
        if (index === fields.length - 1) {
          append(buildEmptyLine(), { shouldFocus: false });
        }
        if (product?.packUnits.length) {
          focusBillCellInput(`[data-bill-item-unit="${index}"] input`);
        } else {
          focusBillCellInput(`[data-bill-item-qty="${index}"] input`, true);
        }
      }
    },
    [append, fields.length, getValues, productMap, setValue],
  );

  const handlePackUnitChange = useCallback(
    (index: number, nextPackUnitId: string) => {
      setFormError(null);
      const productId = getValues(`items.${index}.productId`) ?? "";
      const product = productMap.get(productId);
      setValue(`items.${index}.packUnitId`, nextPackUnitId);
      if (!product) return;

      if (!nextPackUnitId) {
        setValue(`items.${index}.rate`, product.defaultRate);
        if (!product.baseUnitAllowDecimal) {
          const currentQty = getValues(`items.${index}.quantity`) ?? "1";
          if (currentQty.includes(".")) {
            setValue(`items.${index}.quantity`, "1");
          }
        }
        focusBillCellInput(`[data-bill-item-qty="${index}"] input`, true);
        return;
      }

      const pack = product.packUnits.find((p) => p.id === nextPackUnitId);
      if (pack) {
        setValue(`items.${index}.rate`, pack.rate);
      }
      focusBillCellInput(`[data-bill-item-qty="${index}"] input`, true);
    },
    [getValues, productMap, setValue],
  );

  const handleRemoveRow = useCallback(
    (index: number) => {
      remove(index);
    },
    [remove],
  );

  async function onSubmit(values: BillFormValues) {
    setFormError(null);
    const lines = computeBillRowLines(values.items, productMap);
    const invalid = lines.some(
      (line, index) =>
        line === null &&
        !(index === values.items.length - 1 && isEmptyBillRow(values.items[index])),
    );
    if (invalid) {
      setFormError(t.bills.invalidItemsNotice);
      return;
    }

    const submitItems = values.items.filter((item) => !isEmptyBillRow(item));

    const payload = {
      billDate: values.billDate,
      customerId: values.customerId,
      notes: values.notes,
      items: submitItems.map((item) => {
        const hasDiscount = Number(item.discountValue || "0") > 0;
        const normalizedDiscountType: DiscountType = hasDiscount
          ? item.discountType === "none"
            ? "flat"
            : item.discountType
          : "none";
        return {
          productId: item.productId ? item.productId : null,
          legacyBillItemId: item.productId
            ? null
            : (item.legacyBillItemId ?? null),
          packUnitId: item.packUnitId ? item.packUnitId : null,
          quantity: item.quantity,
          rate: item.rate,
          discountType: normalizedDiscountType,
          discountValue: hasDiscount ? item.discountValue : "0",
        };
      }),
    };

    const result = existingBill
      ? await updateBill({ id: existingBill.id, ...payload })
      : await createBill(payload);

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.bills.saveFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title:
        "billNumber" in result && typeof result.billNumber === "string"
          ? formatMessage(t.bills.createdToast, {
              billNumber: result.billNumber,
            })
          : t.bills.updatedToast,
      type: "success",
    });
    setIsNavigating(true);
    router.push(`/dashboard/bills/${result.id}`);
    router.refresh();
  }

  const missingCustomers = !isEdit && options.customers.length === 0;
  const missingProducts = !isEdit && options.products.length === 0;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="6">
        {missingCustomers && (
          <Alert.Root status="warning" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">
              {t.bills.noActiveCustomersWarning}
            </Alert.Title>
          </Alert.Root>
        )}

        {missingProducts && (
          <Alert.Root status="warning" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">
              {t.bills.noActiveProductsWarning}
            </Alert.Title>
          </Alert.Root>
        )}

        <Card.Root variant="outline" bg="bg.panel">
          <Card.Body
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
              }
            }}
          >
            <SimpleGrid columns={{ base: 1, lg: 3 }} gap="4">
              <Field.Root invalid={!!errors.billDate}>
                <Field.Label textStyle="md">
                  {t.bills.billDateLabel}
                </Field.Label>
                <Controller
                  name="billDate"
                  control={control}
                  render={({ field }) => (
                    <SingleDatePicker
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder={t.bills.selectDatePlaceholder}
                      clearable={false}
                      invalid={!!errors.billDate}
                    />
                  )}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.billDate?.message}
                </Field.ErrorText>
              </Field.Root>

              <Field.Root>
                <Field.Label textStyle="md">
                  {t.bills.marketFilterLabel}
                </Field.Label>
                <SearchableCombobox
                  items={marketItems}
                  value={marketFilter}
                  onValueChange={(nextMarket) => {
                    setMarketFilter(nextMarket);
                    if (nextMarket) {
                      const currentCustomerId = getValues("customerId");
                      const currentCustomer = options.customers.find(
                        (c) => c.id === currentCustomerId,
                      );
                      if (
                        currentCustomer &&
                        currentCustomer.marketId !== nextMarket
                      ) {
                        setValue("customerId", "");
                      }
                    }
                  }}
                  placeholder={t.bills.allMarketsOption}
                  emptyLabel={t.customers.noMarketsFound}
                  ariaLabel={t.bills.marketFilterLabel}
                />
              </Field.Root>

              <Field.Root invalid={!!errors.customerId}>
                <Field.Label textStyle="md">
                  {t.bills.customerLabel}
                </Field.Label>
                <Controller
                  name="customerId"
                  control={control}
                  render={({ field }) => (
                    <SearchableCombobox
                      items={customerItems}
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder={t.bills.customerPlaceholder}
                      emptyLabel={t.bills.noCustomersFound}
                      disabled={missingCustomers}
                      invalid={!!errors.customerId}
                    />
                  )}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.customerId?.message}
                </Field.ErrorText>
              </Field.Root>
            </SimpleGrid>
          </Card.Body>
        </Card.Root>

        <Stack gap="4">
          <Heading as="h2" size="lg">
            {t.bills.itemsHeading}
          </Heading>

          <Table.ScrollArea p="px">
            <Table.Root size="md" variant="outline" bg="bg.panel">
              <Table.Header bg="bg.emphasized">
                <Table.Row>
                  <Table.ColumnHeader w="300px" minW="260px">
                    {t.bills.colProduct}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="48" minW="48">
                    {t.bills.colUnit}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="28" minW="28">
                    {t.bills.colQty}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="44" minW="44">
                    {t.bills.colRate}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="44" minW="44">
                    {t.bills.colDiscountType}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="28" minW="28" pe="1.5" textAlign="end">
                    {t.bills.colPrintAmountInr}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="1%" ps="1.5" />
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {fields.map((field: FieldArrayWithId<BillFormValues, "items", "id">, index) => (
                  <BillLineRow
                    key={field.id}
                    index={index}
                    fieldsCount={fields.length}
                    control={control}
                    productMap={productMap}
                    baseProductItems={baseProductItems}
                    trashedProductIds={trashedProductIds}
                    trashedPackUnitIds={trashedPackUnitIds}
                    discountCollection={discountCollection}
                    missingProducts={missingProducts}
                    rowError={errors.items?.[index]}
                    onProductChange={handleProductChange}
                    onPackUnitChange={handlePackUnitChange}
                    onRemove={handleRemoveRow}
                  />
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>
        </Stack>

        <SimpleGrid columns={{ base: 1, lg: 2 }} gap="6" alignItems="start">
          <Field.Root invalid={!!errors.notes}>
            <Textarea
              size="lg"
              bg="bg.panel"
              rows={3}
              aria-label={t.bills.notesLabel}
              placeholder={t.bills.notesPlaceholder}
              {...register("notes")}
            />
            <Field.ErrorText textStyle="sm">
              {errors.notes?.message}
            </Field.ErrorText>
          </Field.Root>

          <BillTotalsCard control={control} productMap={productMap} />
        </SimpleGrid>

        {(formError || errors.items) && (
          <Alert.Root status="error" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">
              {formError ||
                errors.items?.message ||
                errors.items?.root?.message ||
                t.bills.invalidItemsNotice}
            </Alert.Title>
          </Alert.Root>
        )}

        <HStack justify="flex-end" gap="3">
          {isSubmitting || isNavigating ? (
            <Button variant="outline" size="lg" disabled>
              {t.common.cancel}
            </Button>
          ) : (
            <Button asChild variant="outline" size="lg">
              <NextLink href="/dashboard/bills">{t.common.cancel}</NextLink>
            </Button>
          )}
          <Box>
            <Button
              type="submit"
              size="lg"
              loading={isSubmitting || isNavigating}
              disabled={missingCustomers || missingProducts}
            >
              {isEdit ? t.bills.saveUpdateButton : t.bills.saveCreateButton}
            </Button>
          </Box>
        </HStack>
      </Stack>
    </form>
  );
}
