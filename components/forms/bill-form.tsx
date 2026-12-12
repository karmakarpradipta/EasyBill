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
  Field,
  Heading,
  HStack,
  IconButton,
  NumberInput,
  Separator,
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

function buildEmptyLine(defaultProduct?: BillFormOptions["products"][number]): BillLineFormValue {
  return {
    productId: defaultProduct?.id ?? "",
    packUnitId: "",
    quantity: "1",
    rate: defaultProduct?.defaultRate ?? "0.00",
    discountType: "none",
    discountValue: "0",
  };
}

/**
 * Controlled Chakra UI `NumberInput` wired to `react-hook-form` for numeric
 * bill line-item cells (`quantity`, `rate`, and `discountValue`).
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
  name: `items.${number}.${"quantity" | "rate" | "discountValue"}`;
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

  const activeProducts = useMemo(
    () => options.products.filter((p) => p.isActive),
    [options.products],
  );
  const activeCustomers = useMemo(
    () => options.customers.filter((c) => c.isActive),
    [options.customers],
  );

  const selectableCustomers = useMemo(() => {
    const base = isEdit ? options.customers : activeCustomers;
    const filtered = marketFilter
      ? base.filter((c) => c.marketId === marketFilter)
      : base;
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
  }, [activeCustomers, existingBill, isEdit, marketFilter, options.customers]);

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
          label: market.isActive
            ? displayName
            : `${displayName} (${t.common.statusArchived})`,
          keywords: getAlternateNameKeyword(
            market.name,
            market.nameBn,
            language,
          ),
        };
      }),
    [language, options.markets, t.common.statusArchived],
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

  const baseProductItems = useMemo<SearchableComboboxItem[]>(() => {
    const productList = isEdit ? options.products : activeProducts;
    return productList.map((product) => ({
      value: product.id,
      label: getLocalizedName(product.name, product.nameBn, language),
      keywords: getAlternateNameKeyword(
        product.name,
        product.nameBn,
        language,
      ),
    }));
  }, [activeProducts, isEdit, language, options.products]);

  const discountTypeItems = useMemo<SearchableComboboxItem[]>(
    () => [
      { value: "none", label: t.bills.discountNone },
      { value: "flat", label: t.bills.discountFlat },
      { value: "percent", label: t.bills.discountPercent },
    ],
    [t.bills.discountFlat, t.bills.discountNone, t.bills.discountPercent],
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
          discountType: item.discountType,
          discountValue: item.discountValue,
        })),
      }
    : {
        billDate: options.todayDate,
        customerId: activeCustomers[0]?.id ?? "",
        notes: "",
        items: [buildEmptyLine(activeProducts[0])],
      };

  const {
    control,
    register,
    handleSubmit,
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
      items: values.items.map((item) => ({
        productId: item.productId ? item.productId : null,
        legacyBillItemId: item.productId ? null : (item.legacyBillItemId ?? null),
        packUnitId: item.packUnitId ? item.packUnitId : null,
        quantity: item.quantity,
        rate: item.rate,
        discountType: item.discountType,
        discountValue: item.discountType === "none" ? "0" : item.discountValue,
      })),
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

  const missingCustomers = !isEdit && activeCustomers.length === 0;
  const missingProducts = !isEdit && activeProducts.length === 0;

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
                    const base = isEdit ? options.customers : activeCustomers;
                    const firstMatch = nextMarket
                      ? base.find((c) => c.marketId === nextMarket)
                      : base[0];
                    setValue("customerId", firstMatch?.id ?? "");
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
              onClick={() => append(buildEmptyLine(activeProducts[0]))}
            >
              <Plus size={16} />
              {t.bills.addItemButton}
            </Button>
          </HStack>

          <Table.ScrollArea p="px">
            <Table.Root size="md" variant="outline" bg="bg.panel">
              <Table.Header bg="bg.emphasized">
                <Table.Row>
                  <Table.ColumnHeader w="247px" minW="214px">
                    {t.bills.colProduct}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="40" minW="40">
                    {t.bills.colUnit}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="24" minW="24">
                    {t.bills.colQty}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="40" minW="40">
                    {t.bills.colRate}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="32" minW="32">
                    {t.bills.colDiscountType}
                  </Table.ColumnHeader>
                  <Table.ColumnHeader w="24" minW="24" pe="1.5">
                    {t.bills.colDiscountValue}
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
                    ? selectedProduct.packUnits.filter(
                        (pack) =>
                          isEdit ||
                          pack.isActive ||
                          pack.id === currentRow?.packUnitId,
                      )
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

                  const discountType = currentRow?.discountType ?? "none";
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
                  const parsedDiscount =
                    discountType === "none"
                      ? "0"
                      : parseDecimalInput(currentRow?.discountValue || "0", {
                          scale: 2,
                          maxIntegerDigits: discountType === "percent" ? 3 : 12,
                          allowZero: true,
                        });
                  const discountValueInvalid =
                    discountType !== "none" &&
                    (parsedDiscount === null ||
                      (discountType === "percent" &&
                        Number(parsedDiscount) > 100) ||
                      (discountType === "flat" &&
                        parsedRate !== null &&
                        Number(parsedDiscount) > Number(parsedRate)));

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
                          name={`items.${index}.discountType`}
                          control={control}
                          render={({ field: discountTypeField }) => (
                            <SearchableCombobox
                              size="md"
                              items={discountTypeItems}
                              value={discountTypeField.value}
                              onValueChange={(nextType) => {
                                if (nextType) {
                                  discountTypeField.onChange(
                                    nextType as DiscountType,
                                  );
                                }
                              }}
                              emptyLabel={t.bills.noDiscountTypesFound}
                              clearable={false}
                              ariaLabel={t.bills.colDiscountType}
                            />
                          )}
                        />
                      </Table.Cell>

                      <Table.Cell pe="1.5">
                        <BillNumberInput
                          name={`items.${index}.discountValue`}
                          control={control}
                          min={0}
                          max={discountType === "percent" ? 100 : undefined}
                          disabled={discountType === "none"}
                          invalid={discountValueInvalid}
                          ariaLabel={t.bills.colDiscountValue}
                        />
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
              <Stack gap="3">
                <Stack gap="2">
                  {fields.map((field, index) => {
                    const row = watchedItems[index];
                    const product = productMap.get(row?.productId ?? "");
                    const productLabel = product
                      ? getLocalizedName(product.name, product.nameBn, language)
                      : t.bills.selectProduct;
                    const lineCalc = computedLines[index];

                    return (
                      <HStack
                        key={field.id}
                        justify="space-between"
                        align="start"
                        gap="3"
                      >
                        <Text
                          textStyle="sm"
                          fontWeight="medium"
                          color={product ? "fg" : "fg.muted"}
                          minW="0"
                          truncate
                        >
                          {index + 1}. {productLabel}
                        </Text>
                        <Stack gap="0" align="end" flexShrink={0}>
                          <Text
                            textStyle="sm"
                            fontWeight="semibold"
                            color={lineCalc ? "fg" : "fg.error"}
                          >
                            {lineCalc ? formatInr(lineCalc.amount) : "—"}
                          </Text>
                          {lineCalc && Number(lineCalc.discountAmount) > 0 && (
                            <Text textStyle="xs" color="fg.muted">
                              -{formatInr(lineCalc.discountAmount)}
                            </Text>
                          )}
                        </Stack>
                      </HStack>
                    );
                  })}
                </Stack>
                <Separator />
                <HStack justify="space-between">
                  <Text textStyle="md" color="fg.muted">
                    {t.bills.subtotalLabel}
                  </Text>
                  <Text textStyle="md" fontWeight="medium">
                    {formatInr(totals.subtotal)}
                  </Text>
                </HStack>
                <HStack justify="space-between">
                  <Text textStyle="md" color="fg.muted">
                    {t.bills.totalDiscountLabel}
                  </Text>
                  <Text textStyle="md" fontWeight="medium">
                    -{formatInr(totals.totalDiscount)}
                  </Text>
                </HStack>
                <Separator />
                <HStack justify="space-between">
                  <Text textStyle="xl" fontWeight="semibold">
                    {t.bills.grandTotalLabel}
                  </Text>
                  <Text textStyle="xl" fontWeight="bold">
                    {formatInr(totals.totalAmount)}
                  </Text>
                </HStack>
              </Stack>
            </Card.Body>
          </Card.Root>
        </SimpleGrid>

        {formError && (
          <Alert.Root status="error" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">{formError}</Alert.Title>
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
