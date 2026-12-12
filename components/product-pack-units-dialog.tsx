"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Badge,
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
import { Archive, ArchiveRestore, SquarePen, Trash2, X } from "lucide-react";
import {
  createPackUnit,
  deletePackUnit,
  setPackUnitActive,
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

export interface PackUnitRow {
  id: string;
  productId: string;
  name: string;
  nameBn: string | null;
  quantityInBase: string;
  rate: string;
  isActive: boolean;
  isInUse: boolean;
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

export function ProductPackUnitsDialog({
  product,
  onClose,
}: {
  product: ProductWithPacks | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const [editingPack, setEditingPack] = useState<PackUnitRow | null>(null);
  const [rateManuallyEdited, setRateManuallyEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [packToDelete, setPackToDelete] = useState<PackUnitRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const allowDecimal = product?.baseUnitAllowDecimal ?? false;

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

  function handleDialogOpenChange(open: boolean) {
    if (!open && !isSubmitting && !isDeleting) {
      resetToCreateMode();
      onClose();
    }
  }

  async function onSubmit(values: PackFormValues) {
    if (!product) return;
    setFormError(null);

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
  }

  async function handleTogglePackActive(pack: PackUnitRow) {
    setTogglingId(pack.id);
    const result = await setPackUnitActive({
      id: pack.id,
      isActive: !pack.isActive,
    });
    setTogglingId(null);

    if (!result.success) {
      toaster.create({
        title: t.products.packStatusFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: pack.isActive
        ? t.products.packArchivedToast
        : t.products.packRestoredToast,
      type: "success",
    });
    router.refresh();
  }

  async function handleConfirmDeletePack() {
    if (!packToDelete) return;
    setIsDeleting(true);
    const result = await deletePackUnit(packToDelete.id);
    setIsDeleting(false);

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
  }

  const unitLabel = product
    ? product.baseUnitSymbol ||
      getLocalizedName(product.baseUnitName, product.baseUnitNameBn, language)
    : "";
  const qtyField = register("quantityInBase");
  const rateField = register("rate");

  return (
    <>
      <Dialog.Root
        open={!!product}
        onOpenChange={(details) => handleDialogOpenChange(details.open)}
        placement="center"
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
                          ? `${product.baseUnitName} (${product.baseUnitSymbol})`
                          : product.baseUnitName,
                        rate: formatInr(product.defaultRate),
                      })}
                    </Text>
                  )}
                </Stack>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t.common.close}
                  disabled={isSubmitting || isDeleting}
                  onClick={() => handleDialogOpenChange(false)}
                >
                  <X size={18} />
                </IconButton>
              </Dialog.Header>

              <Dialog.Body px="6" py="6">
                <Stack gap="6">
                  <Table.ScrollArea p="px">
                    <Table.Root
                      size="md"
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
                          <Table.ColumnHeader>
                            {t.common.status}
                          </Table.ColumnHeader>
                          <Table.ColumnHeader textAlign="end">
                            {t.common.actions}
                          </Table.ColumnHeader>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {!product || product.packUnits.length === 0 ? (
                          <TableEmptyRow
                            colSpan={5}
                            size="sm"
                            message={t.products.packsEmpty}
                          />
                        ) : (
                          product.packUnits.map((pack) => (
                            <Table.Row key={pack.id}>
                              <Table.Cell>
                                <Text fontWeight="medium" textStyle="sm">
                                  {getLocalizedName(
                                    pack.name,
                                    pack.nameBn,
                                    language,
                                  )}
                                </Text>
                              </Table.Cell>
                              <Table.Cell>
                                <Text textStyle="sm" color="fg.muted">
                                  {formatQuantity(pack.quantityInBase)}{" "}
                                  {unitLabel}
                                </Text>
                              </Table.Cell>
                              <Table.Cell>
                                <Text textStyle="sm" fontWeight="medium">
                                  {formatInr(pack.rate)}
                                </Text>
                              </Table.Cell>
                              <Table.Cell>
                                <Badge
                                  colorPalette={pack.isActive ? "green" : "red"}
                                  size="sm"
                                >
                                  {pack.isActive
                                    ? t.common.statusActive
                                    : t.common.statusArchived}
                                </Badge>
                              </Table.Cell>
                              <Table.Cell textAlign="end">
                                <HStack justify="flex-end" gap="1">
                                  <IconButton
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    colorPalette="green"
                                    aria-label={t.common.edit}
                                    title={t.common.edit}
                                    onClick={() => handleEditClick(pack)}
                                  >
                                    <SquarePen size={14} />
                                  </IconButton>
                                  <IconButton
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    aria-label={
                                      pack.isActive
                                        ? t.common.archive
                                        : t.common.restore
                                    }
                                    title={
                                      pack.isActive
                                        ? t.common.archive
                                        : t.common.restore
                                    }
                                    loading={togglingId === pack.id}
                                    onClick={() => handleTogglePackActive(pack)}
                                  >
                                    {pack.isActive ? (
                                      <Archive size={14} />
                                    ) : (
                                      <ArchiveRestore size={14} />
                                    )}
                                  </IconButton>
                                  <IconButton
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    colorPalette="red"
                                    aria-label={t.common.delete}
                                    title={
                                      pack.isInUse
                                        ? t.products.cannotDeleteInUse
                                        : t.common.delete
                                    }
                                    disabled={pack.isInUse}
                                    onClick={() => setPackToDelete(pack)}
                                  >
                                    <Trash2 size={14} />
                                  </IconButton>
                                </HStack>
                              </Table.Cell>
                            </Table.Row>
                          ))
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
                          <Field.Root invalid={!!errors.name}>
                            <Field.Label textStyle="sm">
                              {t.products.packNameLabel}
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
                          <Field.Root invalid={!!errors.quantityInBase}>
                            <Field.Label textStyle="sm">
                              {formatMessage(t.products.packQtyLabel, {
                                unit: unitLabel,
                              })}
                            </Field.Label>
                            <Input
                              size="lg"
                              type="text"
                              inputMode={allowDecimal ? "decimal" : "numeric"}
                              placeholder={allowDecimal ? "12.5" : "12"}
                              {...qtyField}
                              onChange={(event) => {
                                qtyField.onChange(event);
                                if (product && !rateManuallyEdited) {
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

                          <Field.Root invalid={!!errors.rate}>
                            <Field.Label textStyle="sm">
                              {t.products.packRateLabel}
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
              </Dialog.Body>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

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
