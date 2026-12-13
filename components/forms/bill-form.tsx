"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  type Control,
  Controller,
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
import { Plus, Trash2 } from "lucide-react";
import { createBill, updateBill } from "@/server/bills";
import type { BillDetail, BillFormOptions } from "@/lib/bill-form-data";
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

  const selectableCustomers = useMemo(() => {
    const filtered = marketFilter
      ? options.customers.filter((c) => c.marketId === marketFilter)
      : options.customers;
    if (
      existingBill &&
      !filtered.some((c) => c.id === existingBill.customerId)
    ) {
      const current = options.customers.find(
        (c) => c.id === existingBill.customerId,
      );
      return current ? [current, ...filtered] : filtered;
    }
    return filtered;
  }, [existingBill, marketFilter, options.customers]);

  const productMap = useMemo(
    () => new Map(options.products.map((p) => [p.id, p])),
    [options.products],
  );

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
            }).refine((row) => Boolean(row.productId || row.legacyBillItemId)),
          )
          .min(1, t.validation.billItemsRequired),
      }),
    [t.validation],
  );

  const initialValues: BillFormValues = existingBill
    ? {
        billDate: existingBill.billDate,
        customerId: existingBill.customerId,
        notes: existingBill.notes ?? "",
        items: existingBill.items.map((item) => ({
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
          discountType: item.discountType === "none" ? "flat" : item.discountType,
          discountValue: item.discountType === "none" ? "0" : item.discountValue,
        })),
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

  const rawWatchedItems = useWatch({ control, name: "items" });
  const watchedItems = useMemo(() => rawWatchedItems ?? [], [rawWatchedItems]);

  const computedLines = useMemo(
    () =>
      watchedItems.map((row) => {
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
      }),
    [productMap, watchedItems],
  );

  const hasInvalidLine = computedLines.some((line) => line === null);

  const totals = useMemo(() => {
    const valid = computedLines.filter(
      (line): line is NonNullable<typeof line> => line !== null,
    );
    return calculateBillTotals(valid);
  }, [computedLines]);

  function handleProductChange(index: number, nextProductId: string) {
    const product = productMap.get(nextProductId);
    setValue(`items.${index}.productId`, nextProductId);
    setValue(`items.${index}.legacyBillItemId`, undefined);
    setValue(`items.${index}.legacyProductLabel`, undefined);
    setValue(`items.${index}.legacyUnitLabel`, undefined);
    setValue(`items.${index}.packUnitId`, "");
    setValue(`items.${index}.rate`, product?.defaultRate ?? "0.00");
    if (!product?.baseUnitAllowDecimal) {
      const currentQty = watchedItems[index]?.quantity ?? "1";
      if (currentQty.includes(".")) {
        setValue(`items.${index}.quantity`, "1");
      }
    }
  }

  function handlePackUnitChange(index: number, nextPackUnitId: string) {
    const product = productMap.get(watchedItems[index]?.productId ?? "");
    setValue(`items.${index}.packUnitId`, nextPackUnitId);
    if (!product) return;

    if (!nextPackUnitId) {
      setValue(`items.${index}.rate`, product.defaultRate);
      if (!product.baseUnitAllowDecimal) {
        const currentQty = watchedItems[index]?.quantity ?? "1";
        if (currentQty.includes(".")) {
          setValue(`items.${index}.quantity`, "1");
        }
      }
      return;
    }

    const pack = product.packUnits.find((p) => p.id === nextPackUnitId);
    if (pack) {
      setValue(`items.${index}.rate`, pack.rate);
    }
  }

  async function onSubmit(values: BillFormValues) {
    setFormError(null);
    if (hasInvalidLine) {
      setFormError(t.bills.invalidItemsNotice);
      return;
    }

    const payload = {
      billDate: values.billDate,
      customerId: values.customerId,
      notes: values.notes,
      items: values.items.map((item) => {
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
          <Card.Body>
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
          <HStack justify="space-between" align="center" wrap="wrap" gap="3">
            <Heading as="h2" size="lg">
              {t.bills.itemsHeading}
            </Heading>
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={missingProducts}
              onClick={() => append(buildEmptyLine())}
            >
              <Plus size={16} />
              {t.bills.addItemButton}
            </Button>
          </HStack>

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
                  <Table.ColumnHeader w="24" minW="24">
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
                {fields.map((field, index) => {
                  const currentRow = watchedItems[index];
                  const selectedProduct = productMap.get(
                    currentRow?.productId ?? "",
                  );
                  const legacyValue =
                    !currentRow?.productId && currentRow?.legacyBillItemId
                      ? `__legacy__:${currentRow.legacyBillItemId}`
                      : "";
                  const availableProductItems =
                    legacyValue && currentRow?.legacyProductLabel
                      ? [
                          {
                            value: legacyValue,
                            label: `${currentRow.legacyProductLabel} (${t.bills.deletedSnapshotBadge})`,
                            keywords: null,
                          },
                          ...baseProductItems,
                        ]
                      : selectedProduct &&
                          !baseProductItems.some(
                            (p) => p.value === selectedProduct.id,
                          )
                        ? [
                            {
                              value: selectedProduct.id,
                              label: getLocalizedName(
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
                          ]
                        : baseProductItems;

                  const packList = selectedProduct
                    ? selectedProduct.packUnits
                    : [];

                  const unitItems: SearchableComboboxItem[] = selectedProduct
                    ? [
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
                        ...packList.map((pack) => ({
                          value: pack.id,
                          label: getLocalizedName(
                            pack.name,
                            pack.nameBn,
                            language,
                          ),
                          keywords: getAlternateNameKeyword(
                            pack.name,
                            pack.nameBn,
                            language,
                          ),
                        })),
                      ]
                    : [];

                  const lineCalc = computedLines[index];
                  const discountType: "flat" | "percent" =
                    currentRow?.discountType === "percent" ? "percent" : "flat";
                  const allowDecimalQuantity = currentRow?.packUnitId
                    ? true
                    : (selectedProduct?.baseUnitAllowDecimal ?? true);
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
                  const rateInvalid =
                    currentRow?.rate !== undefined && parsedRate === null;
                  const parsedDiscount = parseDecimalInput(
                    currentRow?.discountValue || "0",
                    {
                      scale: 2,
                      maxIntegerDigits: discountType === "percent" ? 3 : 12,
                      allowZero: true,
                    },
                  );
                  const discountValueInvalid =
                    parsedDiscount === null ||
                    (discountType === "percent" &&
                      Number(parsedDiscount) > 100) ||
                    (discountType === "flat" &&
                      parsedRate !== null &&
                      Number(parsedDiscount) > Number(parsedRate));

                  return (
                    <Table.Row key={field.id} verticalAlign="top">
                      <Table.Cell>
                        <SearchableCombobox
                          size="md"
                          items={availableProductItems}
                          value={legacyValue || (currentRow?.productId ?? "")}
                          onValueChange={(nextProductId) => {
                            if (nextProductId.startsWith("__legacy__:")) return;
                            handleProductChange(index, nextProductId);
                          }}
                          placeholder={t.bills.selectProduct}
                          emptyLabel={t.bills.noProductsFound}
                          invalid={Boolean(
                            errors.items?.[index] &&
                              !currentRow?.productId &&
                              !currentRow?.legacyBillItemId,
                          )}
                          ariaLabel={t.bills.colProduct}
                        />
                      </Table.Cell>

                      <Table.Cell>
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
                                ? currentRow?.packUnitId ||
                                  BASE_UNIT_COMBOBOX_VALUE
                                : ""
                          }
                          onValueChange={(nextUnitId) => {
                            if (nextUnitId === "__legacy_unit__") return;
                            handlePackUnitChange(
                              index,
                              nextUnitId === BASE_UNIT_COMBOBOX_VALUE
                                ? ""
                                : nextUnitId,
                            );
                          }}
                          placeholder={t.bills.baseUnitBadge}
                          emptyLabel={t.products.noUnitsFound}
                          clearable={false}
                          disabled={!selectedProduct}
                          ariaLabel={t.bills.colUnit}
                        />
                      </Table.Cell>

                      <Table.Cell>
                        <BillNumberInput
                          name={`items.${index}.quantity`}
                          control={control}
                          min={allowDecimalQuantity ? 0 : 1}
                          inputMode={
                            allowDecimalQuantity ? "decimal" : "numeric"
                          }
                          invalid={qtyInvalid}
                          ariaLabel={t.bills.colQty}
                        />
                      </Table.Cell>

                      <Table.Cell>
                        <BillNumberInput
                          name={`items.${index}.rate`}
                          control={control}
                          min={0}
                          inputMode="decimal"
                          invalid={rateInvalid}
                          ariaLabel={t.bills.colRate}
                        />
                      </Table.Cell>

                      <Table.Cell>
                        <Controller
                          name={`items.${index}.discountValue`}
                          control={control}
                          render={({ field: discountValField }) => (
                            <Controller
                              name={`items.${index}.discountType`}
                              control={control}
                              render={({ field: discountTypeField }) => {
                                const effectiveType =
                                  discountTypeField.value === "percent"
                                    ? "percent"
                                    : "flat";
                                return (
                                  <Group attached w="full">
                                    <NumberInput.Root
                                      size="md"
                                      flex="1"
                                      minW="0"
                                      value={discountValField.value ?? ""}
                                      min={0}
                                      max={
                                        effectiveType === "percent"
                                          ? 100
                                          : undefined
                                      }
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
                                            {effectiveType === "percent"
                                              ? "%"
                                              : "₹"}
                                          </Select.ValueText>
                                        </Select.Trigger>
                                        <Select.IndicatorGroup pe="1.5">
                                          <Select.Indicator />
                                        </Select.IndicatorGroup>
                                      </Select.Control>
                                      <Portal>
                                        <Select.Positioner>
                                          <Select.Content minW="36">
                                            {discountCollection.items.map(
                                              (item) => (
                                                <Select.Item
                                                  key={item.value}
                                                  item={item}
                                                >
                                                  <Select.ItemText>
                                                    {item.menuLabel}
                                                  </Select.ItemText>
                                                  <Select.ItemIndicator />
                                                </Select.Item>
                                              ),
                                            )}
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
                            color={lineCalc ? "fg" : "fg.error"}
                            whiteSpace="nowrap"
                          >
                            {lineCalc ? formatInr(lineCalc.amount) : "—"}
                          </Text>
                          {lineCalc && Number(lineCalc.discountAmount) > 0 && (
                            <Text
                              textStyle="xs"
                              color="fg.muted"
                              whiteSpace="nowrap"
                            >
                              -{formatInr(lineCalc.discountAmount)}
                            </Text>
                          )}
                        </Stack>
                      </Table.Cell>

                      <Table.Cell ps="1.5" textAlign="end">
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="md"
                          colorPalette="red"
                          aria-label={t.bills.removeItem}
                          title={t.bills.removeItem}
                          disabled={fields.length <= 1}
                          onClick={() => remove(index)}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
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
              placeholder={t.bills.notesPlaceholder}
              {...register("notes")}
            />
            <Field.ErrorText textStyle="sm">
              {errors.notes?.message}
            </Field.ErrorText>
          </Field.Root>

          <Card.Root variant="outline" bg="bg.panel">
            <Card.Body>
              <HStack justify="space-between" gap="3">
                <Text textStyle="xl" fontWeight="semibold">
                  {t.bills.grandTotalLabel}
                </Text>
                <Text textStyle="xl" fontWeight="bold">
                  {formatInr(totals.totalAmount)}
                </Text>
              </HStack>
            </Card.Body>
          </Card.Root>
        </SimpleGrid>

        {(formError || errors.items) && (
          <Alert.Root status="error" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">
              {formError || t.bills.invalidItemsNotice}
            </Alert.Title>
          </Alert.Root>
        )}

        <HStack justify="flex-end" gap="3">
          <Button asChild variant="outline" size="lg" disabled={isSubmitting}>
            <NextLink href="/dashboard/bills">{t.common.cancel}</NextLink>
          </Button>
          <Box>
            <Button
              type="submit"
              size="lg"
              loading={isSubmitting}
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
