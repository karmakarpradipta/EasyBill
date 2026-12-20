"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import Decimal from "decimal.js";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Box,
  Button,
  Dialog,
  Field,
  Heading,
  HStack,
  IconButton,
  Input,
  Portal,
  Separator,
  SimpleGrid,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { SquarePen, Trash2, X } from "lucide-react";
import {
  createPackUnit,
  deletePackUnit,
  updatePackUnit,
} from "@/server/products";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import {
  calculatePackRate,
  formatInr,
  formatQuantity,
  parseDecimalInput,
} from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

export interface PackUnitRow {
  id: string;
  productId: string;
  name: string;
  nameBn: string | null;
  quantityInBase: string;
  rate: string;
}

export interface ProductWithPacks {
  id: string;
  name: string;
  nameBn: string | null;
  baseUnitName: string;
  baseUnitNameBn: string | null;
  baseUnitSymbol: string | null;
  baseUnitAllowDecimal: boolean;
  defaultRate: string;
  packUnits: PackUnitRow[];
}

interface PackFormValues {
  name: string;
  nameBn: string;
  quantityInBase: string;
  rate: string;
}

function getEffectiveUnitRate(rate: string, quantityInBase: string): string {
  try {
    const qty = new Decimal(quantityInBase);
    if (!qty.isFinite() || qty.lte(0)) return formatInr(0);
    return formatInr(new Decimal(rate).div(qty).toFixed(2));
  } catch {
    return formatInr(0);
  }
}

/**
 * Shared pack-units table and inline Add / Edit / Delete workflow used inside
 * both `ProductPackUnitsDialog` and the dedicated `/dashboard/products/[id]` page.
 */
export function ProductPackUnitsPanel({
  product,
  detailed = false,
  onBusyChange,
}: {
  product: ProductWithPacks;
  detailed?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const [editingPack, setEditingPack] = useState<PackUnitRow | null>(null);
  const [rateManuallyEdited, setRateManuallyEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [packToDelete, setPackToDelete] = useState<PackUnitRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const allowDecimal = product.baseUnitAllowDecimal;

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validation.packNameRequired)
          .max(80, t.validation.packNameMax),
        nameBn: z.string().trim().max(150, t.validation.nameBnMax),
        quantityInBase: z
          .string()
          .trim()
          .refine(
            (val) =>
              parseDecimalInput(val, {
                scale: allowDecimal ? 3 : 0,
                maxIntegerDigits: 11,
                allowZero: false,
              }) !== null,
            allowDecimal
              ? t.validation.packQtyDecimalInvalid
              : t.validation.packQtyWholeInvalid,
          ),
        rate: z
          .string()
          .trim()
          .refine(
            (val) =>
              parseDecimalInput(val, {
                scale: 2,
                maxIntegerDigits: 12,
                allowZero: true,
              }) !== null,
            t.validation.rateInvalid,
          ),
      }),
    [allowDecimal, t.validation],
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PackFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      nameBn: "",
      quantityInBase: "",
      rate: "",
    },
  });

  function resetToCreateMode() {
    setEditingPack(null);
    setRateManuallyEdited(false);
    setFormError(null);
    reset({ name: "", nameBn: "", quantityInBase: "", rate: "" });
  }

  function handleEditClick(pack: PackUnitRow) {
    setEditingPack(pack);
    setRateManuallyEdited(true);
    setFormError(null);
    reset({
      name: pack.name,
      nameBn: pack.nameBn ?? "",
      quantityInBase: formatQuantity(pack.quantityInBase),
      rate: pack.rate,
    });
  }

  async function onSubmit(values: PackFormValues) {
    setFormError(null);
    onBusyChange?.(true);
    try {
      const result = editingPack
        ? await updatePackUnit({
            id: editingPack.id,
            productId: product.id,
            ...values,
          })
        : await createPackUnit({
            productId: product.id,
            ...values,
          });

      if (!result.success) {
        setFormError(result.message);
        toaster.create({
          title: t.products.packSaveFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      toaster.create({
        title: editingPack
          ? t.products.packUpdatedToast
          : t.products.packCreatedToast,
        type: "success",
      });
      resetToCreateMode();
      router.refresh();
    } catch {
      const message = t.common.errorDescription;
      setFormError(message);
      toaster.create({
        title: t.products.packSaveFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      onBusyChange?.(false);
    }
  }

  async function handleConfirmDeletePack() {
    if (!packToDelete) return;
    setIsDeleting(true);
    onBusyChange?.(true);
    try {
      const result = await deletePackUnit(packToDelete.id);

      if (!result.success) {
        toaster.create({
          title: t.products.packDeleteFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      toaster.create({
        title: t.products.packDeletedToast,
        type: "success",
      });
      if (editingPack?.id === packToDelete.id) {
        resetToCreateMode();
      }
      setPackToDelete(null);
      router.refresh();
    } catch {
      toaster.create({
        title: t.products.packDeleteFailedTitle,
        description: t.common.errorDescription,
        type: "error",
      });
    } finally {
      setIsDeleting(false);
      onBusyChange?.(false);
    }
  }

  const unitLabel =
    product.baseUnitSymbol ||
    getLocalizedName(product.baseUnitName, product.baseUnitNameBn, language);
  const qtyField = register("quantityInBase");
  const rateField = register("rate");

  return (
    <>
      <Stack gap="6">
        <Table.ScrollArea p="px">
          <Table.Root
            size={detailed ? "lg" : "md"}
            variant="outline"
            interactive
            bg="bg.panel"
          >
            <Table.Header bg="bg.emphasized">
              <Table.Row>
                <Table.ColumnHeader>
                  {t.products.packsColName}
                </Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.packsColQty}
                </Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.packsColRate}
                </Table.ColumnHeader>
                {detailed && (
                  <Table.ColumnHeader>
                    {t.products.effectiveUnitRateCol}
                  </Table.ColumnHeader>
                )}
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {product.packUnits.length === 0 ? (
                <TableEmptyRow
                  colSpan={detailed ? 5 : 4}
                  size="sm"
                  message={t.products.packsEmpty}
                />
              ) : (
                product.packUnits.map((pack) => {
                  const localizedPackName = getLocalizedName(
                    pack.name,
                    pack.nameBn,
                    language,
                  );
                  const secondaryPackName =
                    detailed && pack.nameBn
                      ? language === "bn"
                        ? pack.name
                        : pack.nameBn
                      : null;

                  return (
                    <Table.Row key={pack.id}>
                      <Table.Cell>
                        <Stack gap="0.5">
                          <Text
                            fontWeight="medium"
                            textStyle={detailed ? "md" : "sm"}
                          >
                            {localizedPackName}
                          </Text>
                          {secondaryPackName && (
                            <Text textStyle="xs" color="fg.muted">
                              {secondaryPackName}
                            </Text>
                          )}
                        </Stack>
                      </Table.Cell>
                      <Table.Cell>
                        <Text
                          textStyle={detailed ? "md" : "sm"}
                          color="fg.muted"
                        >
                          {formatQuantity(pack.quantityInBase)} {unitLabel}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text
                          textStyle={detailed ? "md" : "sm"}
                          fontWeight="medium"
                        >
                          {formatInr(pack.rate)}
                        </Text>
                      </Table.Cell>
                      {detailed && (
                        <Table.Cell>
                          <Text textStyle="sm" color="fg.muted">
                            {getEffectiveUnitRate(
                              pack.rate,
                              pack.quantityInBase,
                            )}{" "}
                            / {unitLabel}
                          </Text>
                        </Table.Cell>
                      )}
                      <Table.Cell textAlign="end">
                        <HStack justify="flex-end" gap="1">
                          <Tooltip content={t.common.edit}>
                            <IconButton
                              type="button"
                              variant="ghost"
                              size={detailed ? "sm" : "xs"}
                              colorPalette="green"
                              aria-label={t.common.edit}
                              onClick={() => handleEditClick(pack)}
                            >
                              <SquarePen size={detailed ? 16 : 14} />
                            </IconButton>
                          </Tooltip>
                          <Tooltip content={t.common.delete}>
                            <IconButton
                              type="button"
                              variant="ghost"
                              size={detailed ? "sm" : "xs"}
                              colorPalette="red"
                              aria-label={t.common.delete}
                              onClick={() => setPackToDelete(pack)}
                            >
                              <Trash2 size={detailed ? 16 : 14} />
                            </IconButton>
                          </Tooltip>
                        </HStack>
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>

        <Separator />

        <Box>
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <Stack gap="4">
              <HStack justify="space-between" align="center">
                <Heading as="h3" size="md">
                  {editingPack
                    ? t.products.packEditTitle
                    : t.products.packAddTitle}
                </Heading>
                {editingPack && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={resetToCreateMode}
                  >
                    {t.products.packCancelEdit}
                  </Button>
                )}
              </HStack>

              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                <Field.Root required invalid={!!errors.name}>
                  <Field.Label textStyle="sm">
                    {t.products.packNameLabel}
                    <Field.RequiredIndicator />
                  </Field.Label>
                  <Input
                    size="lg"
                    type="text"
                    placeholder={t.products.packNamePlaceholder}
                    {...register("name")}
                  />
                  <Field.ErrorText textStyle="sm">
                    {errors.name?.message}
                  </Field.ErrorText>
                </Field.Root>

                <Field.Root invalid={!!errors.nameBn}>
                  <Field.Label textStyle="sm">
                    {t.common.nameBnLabel}
                  </Field.Label>
                  <Input
                    size="lg"
                    type="text"
                    placeholder={t.common.nameBnPlaceholder}
                    {...register("nameBn")}
                  />
                  <Field.ErrorText textStyle="sm">
                    {errors.nameBn?.message}
                  </Field.ErrorText>
                </Field.Root>
              </SimpleGrid>

              <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                <Field.Root required invalid={!!errors.quantityInBase}>
                  <Field.Label textStyle="sm">
                    {formatMessage(t.products.packQtyLabel, {
                      unit: unitLabel,
                    })}
                    <Field.RequiredIndicator />
                  </Field.Label>
                  <Input
                    size="lg"
                    type="text"
                    inputMode={allowDecimal ? "decimal" : "numeric"}
                    placeholder={allowDecimal ? "12.5" : "12"}
                    {...qtyField}
                    onChange={(event) => {
                      qtyField.onChange(event);
                      if (!rateManuallyEdited) {
                        const prefilled = calculatePackRate(
                          event.target.value,
                          product.defaultRate,
                        );
                        if (prefilled) {
                          setValue("rate", prefilled);
                        }
                      }
                    }}
                  />
                  <Field.HelperText textStyle="xs">
                    {allowDecimal
                      ? t.products.packQtyHintDecimal
                      : t.products.packQtyHintWhole}
                  </Field.HelperText>
                  <Field.ErrorText textStyle="sm">
                    {errors.quantityInBase?.message}
                  </Field.ErrorText>
                </Field.Root>

                <Field.Root required invalid={!!errors.rate}>
                  <Field.Label textStyle="sm">
                    {t.products.packRateLabel}
                    <Field.RequiredIndicator />
                  </Field.Label>
                  <Input
                    size="lg"
                    type="text"
                    inputMode="decimal"
                    placeholder={t.products.defaultRatePlaceholder}
                    {...rateField}
                    onChange={(event) => {
                      rateField.onChange(event);
                      setRateManuallyEdited(
                        event.target.value.trim().length > 0,
                      );
                    }}
                  />
                  <Field.HelperText textStyle="xs">
                    {t.products.packRateHelper}
                  </Field.HelperText>
                  <Field.ErrorText textStyle="sm">
                    {errors.rate?.message}
                  </Field.ErrorText>
                </Field.Root>
              </SimpleGrid>

              {formError && (
                <Alert.Root status="error" size="md">
                  <Alert.Indicator />
                  <Alert.Title textStyle="sm">{formError}</Alert.Title>
                </Alert.Root>
              )}

              <HStack justify="flex-end">
                <Button type="submit" size="md" loading={isSubmitting}>
                  {editingPack
                    ? t.products.packSaveButton
                    : t.products.packAddButton}
                </Button>
              </HStack>
            </Stack>
          </form>
        </Box>
      </Stack>

      <ConfirmDialog
        open={!!packToDelete}
        onOpenChange={(open) => {
          if (!open) setPackToDelete(null);
        }}
        title={t.products.packDeleteModalTitle}
        description={
          packToDelete
            ? formatMessage(t.products.packDeleteConfirmText, {
                name: getLocalizedName(
                  packToDelete.name,
                  packToDelete.nameBn,
                  language,
                ),
              })
            : ""
        }
        cancelLabel={t.common.cancel}
        confirmLabel={t.common.delete}
        loading={isDeleting}
        onConfirm={handleConfirmDeletePack}
      />
    </>
  );
}

export function ProductPackUnitsDialog({
  product,
  onClose,
}: {
  product: ProductWithPacks | null;
  onClose: () => void;
}) {
  const { language, t } = useLanguage();
  const [isBusy, setIsBusy] = useState(false);

  function handleDialogOpenChange(open: boolean) {
    if (!open && !isBusy) {
      onClose();
    }
  }

  return (
    <Dialog.Root
      open={!!product}
      onOpenChange={(details) => handleDialogOpenChange(details.open)}
      placement="center"
      scrollBehavior="inside"
      size="lg"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="4">
          <Dialog.Content rounded="xl">
            <Dialog.Header
              px="6"
              py="4"
              borderBottomWidth="1px"
              alignItems="center"
              justifyContent="space-between"
            >
              <Stack gap="0.5">
                <Dialog.Title textStyle="xl">
                  {product
                    ? formatMessage(t.products.packsModalTitle, {
                        name: getLocalizedName(
                          product.name,
                          product.nameBn,
                          language,
                        ),
                      })
                    : ""}
                </Dialog.Title>
                {product && (
                  <Text textStyle="xs" color="fg.muted">
                    {formatMessage(t.products.packsModalSubtitle, {
                      unit: product.baseUnitSymbol
                        ? `${getLocalizedName(
                            product.baseUnitName,
                            product.baseUnitNameBn,
                            language,
                          )} (${product.baseUnitSymbol})`
                        : getLocalizedName(
                            product.baseUnitName,
                            product.baseUnitNameBn,
                            language,
                          ),
                      rate: formatInr(product.defaultRate),
                    })}
                  </Text>
                )}
              </Stack>
              <Tooltip content={t.common.close}>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t.common.close}
                  disabled={isBusy}
                  onClick={() => handleDialogOpenChange(false)}
                >
                  <X size={18} />
                </IconButton>
              </Tooltip>
            </Dialog.Header>

            <Dialog.Body px="6" py="6">
              {product && (
                <ProductPackUnitsPanel
                  key={product.id}
                  product={product}
                  onBusyChange={setIsBusy}
                />
              )}
            </Dialog.Body>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
