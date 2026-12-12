"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Field,
  HStack,
  IconButton,
  Input,
  Portal,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { Archive, ArchiveRestore, Package, SearchX, SquarePen, Trash2, X } from "lucide-react";
import {
  createProduct,
  deleteProduct,
  setProductActive,
  updateProduct,
} from "@/server/products";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
} from "@/lib/i18n";
import { formatInr, parseDecimalInput } from "@/lib/money";
import type { ListStatusFilter } from "@/lib/pagination";
import { useLanguage } from "@/components/language-provider";
import { ProductPackUnitsDialog } from "@/components/product-pack-units-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import {
  SearchableCombobox,
  type SearchableComboboxItem,
} from "@/components/ui/searchable-combobox";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import type { ProductRow, UnitOption } from "@/lib/master-lists-query";

export type { ProductRow, UnitOption };

interface ProductFormValues {
  name: string;
  nameBn: string;
  baseUnitId: string;
  defaultRate: string;
}

export function ProductsManager({
  initialProducts,
  initialNextCursor,
  initialHasMore,
  units,
  query,
  status,
}: {
  initialProducts: ProductRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  units: UnitOption[];
  query: string;
  status: ListStatusFilter;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const filterKey = `${query}|${status}`;
  const {
    items: loadedProducts,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<ProductRow>({
    initialItems: initialProducts,
    initialNextCursor,
    initialHasMore,
    filterKey,
    apiPath: "/api/products",
    queryParams: {
      q: query,
      status: status === "all" ? "" : status,
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<ProductRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [packDialogProductId, setPackDialogProductId] = useState<string | null>(
    null,
  );
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  const activeUnits = useMemo(
    () => units.filter((item) => item.isActive),
    [units],
  );

  const selectableUnits = useMemo(() => {
    if (!editingProduct) return activeUnits;
    const hasEditingUnit = activeUnits.some(
      (item) => item.id === editingProduct.baseUnitId,
    );
    if (hasEditingUnit) return activeUnits;

    const currentArchived = units.find(
      (item) => item.id === editingProduct.baseUnitId,
    );
    return currentArchived ? [currentArchived, ...activeUnits] : activeUnits;
  }, [activeUnits, editingProduct, units]);

  const selectableUnitItems = useMemo<SearchableComboboxItem[]>(
    () =>
      selectableUnits.map((unit) => {
        const displayName = getLocalizedName(unit.name, unit.nameBn, language);
        const altName = getAlternateNameKeyword(
          unit.name,
          unit.nameBn,
          language,
        );
        const keywords = [altName, unit.symbol].filter(Boolean).join(" ") || null;
        return {
          value: unit.id,
          label: `${unit.symbol ? `${displayName} (${unit.symbol})` : displayName}${!unit.isActive ? ` (${t.common.statusArchived})` : ""}`,
          keywords,
        };
      }),
    [language, selectableUnits, t.common.statusArchived],
  );

  const activePackProduct = useMemo(
    () => loadedProducts.find((item) => item.id === packDialogProductId) ?? null,
    [loadedProducts, packDialogProductId],
  );

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validation.productNameRequired)
          .max(150, t.validation.productNameMax),
        nameBn: z.string().trim().max(150, t.validation.nameBnMax),
        baseUnitId: z.string().min(1, t.validation.baseUnitRequired),
        defaultRate: z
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
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      nameBn: "",
      baseUnitId: activeUnits[0]?.id ?? "",
      defaultRate: "0.00",
    },
  });

  function openCreateModal() {
    setEditingProduct(null);
    setFormError(null);
    reset({
      name: "",
      nameBn: "",
      baseUnitId: activeUnits[0]?.id ?? "",
      defaultRate: "0.00",
    });
    setIsFormOpen(true);
  }

  function openEditModal(item: ProductRow) {
    setEditingProduct(item);
    setFormError(null);
    reset({
      name: item.name,
      nameBn: item.nameBn ?? "",
      baseUnitId: item.baseUnitId,
      defaultRate: item.defaultRate,
    });
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (isSubmitting) return;
    setIsFormOpen(open);
    if (!open) {
      setEditingProduct(null);
      setFormError(null);
    }
  }

  async function onSubmit(values: ProductFormValues) {
    setFormError(null);
    const result = editingProduct
      ? await updateProduct({ id: editingProduct.id, ...values })
      : await createProduct(values);

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.products.saveFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: editingProduct
        ? t.products.updatedToast
        : t.products.createdToast,
      type: "success",
    });
    setIsFormOpen(false);
    setEditingProduct(null);
    router.refresh();
  }

  async function handleToggleActive(item: ProductRow) {
    setTogglingId(item.id);
    const result = await setProductActive({
      id: item.id,
      isActive: !item.isActive,
    });
    setTogglingId(null);

    if (!result.success) {
      toaster.create({
        title: t.products.statusFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: item.isActive
        ? t.products.archivedToast
        : t.products.restoredToast,
      type: "success",
    });
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!productToDelete) return;
    setIsDeleting(true);
    const result = await deleteProduct(productToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      toaster.create({
        title: t.products.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.products.deletedToast,
      type: "success",
    });
    setProductToDelete(null);
    router.refresh();
  }

  const hasFilters = query.length > 0 || status !== "all";
  const hasNoSelectableUnits = selectableUnits.length === 0;

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        status={status}
        searchPlaceholder={t.products.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={openCreateModal}
      />

      <Stack gap="4">
        <Table.ScrollArea p="px">
          <Table.Root size="lg" variant="outline" interactive stickyHeader bg="bg.panel">
            <Table.Header bg="bg.emphasized">
              <Table.Row>
                <Table.ColumnHeader>{t.products.colProduct}</Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.colBaseUnit}
                </Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.colDefaultRate}
                </Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.colPackUnits}
                </Table.ColumnHeader>
                <Table.ColumnHeader>{t.common.status}</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedProducts.length === 0 ? (
                <TableEmptyRow
                  colSpan={6}
                  icon={hasFilters ? <SearchX /> : undefined}
                  message={
                    hasFilters ? t.products.emptyFiltered : t.products.emptyDefault
                  }
                />
              ) : (
                loadedProducts.map((item) => {
                  const packCount = item.packUnits.length;
                  const packButtonLabel =
                    packCount === 0
                      ? t.products.packCountZero
                      : packCount === 1
                        ? t.products.packCountSingle
                        : formatMessage(t.products.packCountLabel, {
                            count: packCount,
                          });
                  const localizedUnitName = getLocalizedName(
                    item.baseUnitName,
                    item.baseUnitNameBn,
                    language,
                  );
                  const unitDisplay = item.baseUnitSymbol
                    ? `${localizedUnitName} (${item.baseUnitSymbol})`
                    : localizedUnitName;

                  return (
                    <Table.Row key={item.id}>
                      <Table.Cell>
                        <Text fontWeight="medium" textStyle="lg">
                          {getLocalizedName(item.name, item.nameBn, language)}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" color="fg.muted">
                          {unitDisplay}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" fontWeight="medium">
                          {formatInr(item.defaultRate)}
                          <Text as="span" textStyle="sm" color="fg.muted">
                            {" "}
                            / {item.baseUnitSymbol || localizedUnitName}
                          </Text>
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setPackDialogProductId(item.id)}
                        >
                          <Package size={15} />
                          {packButtonLabel}
                        </Button>
                      </Table.Cell>
                      <Table.Cell>
                        <Badge
                          colorPalette={item.isActive ? "green" : "red"}
                          size="lg"
                        >
                          {item.isActive
                            ? t.common.statusActive
                            : t.common.statusArchived}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell textAlign="end">
                        <HStack justify="flex-end" gap="1">
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            colorPalette="green"
                            aria-label={t.common.edit}
                            title={t.common.edit}
                            onClick={() => openEditModal(item)}
                          >
                            <SquarePen size={16} />
                          </IconButton>
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            aria-label={
                              item.isActive ? t.common.archive : t.common.restore
                            }
                            title={
                              item.isActive ? t.common.archive : t.common.restore
                            }
                            loading={togglingId === item.id}
                            onClick={() => handleToggleActive(item)}
                          >
                            {item.isActive ? (
                              <Archive size={16} />
                            ) : (
                              <ArchiveRestore size={16} />
                            )}
                          </IconButton>
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            colorPalette="red"
                            aria-label={t.common.delete}
                            title={t.common.delete}
                            onClick={() => setProductToDelete(item)}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </HStack>
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>

        <InfiniteScrollFooter
          itemCount={loadedProducts.length}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          sentinelRef={sentinelRef}
          onLoadMore={() => void loadMore()}
        />
      </Stack>

      <Dialog.Root
        open={isFormOpen}
        onOpenChange={(details) => handleFormOpenChange(details.open)}
        placement="center"
        size="md"
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner p="4">
            <Dialog.Content ref={dialogContentRef} rounded="xl">
              <Dialog.Header
                px="6"
                py="4"
                borderBottomWidth="1px"
                alignItems="center"
                justifyContent="space-between"
              >
                <Dialog.Title textStyle="xl">
                  {editingProduct
                    ? t.products.editModalTitle
                    : t.products.createModalTitle}
                </Dialog.Title>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t.common.close}
                  disabled={isSubmitting}
                  onClick={() => handleFormOpenChange(false)}
                >
                  <X size={18} />
                </IconButton>
              </Dialog.Header>

              <form onSubmit={handleSubmit(onSubmit)} noValidate>
                <Dialog.Body px="6" py="6">
                  <Stack gap="5">
                    {hasNoSelectableUnits && (
                      <Alert.Root status="warning" size="md">
                        <Alert.Indicator />
                        <Alert.Title textStyle="sm">
                          {t.products.noActiveUnitsWarning}
                        </Alert.Title>
                      </Alert.Root>
                    )}

                    <Field.Root invalid={!!errors.name}>
                      <Field.Label textStyle="md">
                        {t.products.nameLabel}
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.products.namePlaceholder}
                        {...register("name")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.name?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root invalid={!!errors.nameBn}>
                      <Field.Label textStyle="md">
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

                    <Field.Root invalid={!!errors.baseUnitId}>
                      <Field.Label textStyle="md">
                        {t.products.baseUnitLabel}
                      </Field.Label>
                      <Controller
                        name="baseUnitId"
                        control={control}
                        render={({ field }) => (
                          <SearchableCombobox
                            items={selectableUnitItems}
                            value={field.value}
                            onValueChange={field.onChange}
                            placeholder={t.products.baseUnitPlaceholder}
                            emptyLabel={t.products.noUnitsFound}
                            disabled={hasNoSelectableUnits}
                            invalid={!!errors.baseUnitId}
                            portalRef={dialogContentRef}
                          />
                        )}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.baseUnitId?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root invalid={!!errors.defaultRate}>
                      <Field.Label textStyle="md">
                        {t.products.defaultRateLabel}
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        inputMode="decimal"
                        placeholder={t.products.defaultRatePlaceholder}
                        {...register("defaultRate")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.defaultRate?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    {formError && (
                      <Alert.Root status="error" size="md">
                        <Alert.Indicator />
                        <Alert.Title textStyle="sm">{formError}</Alert.Title>
                      </Alert.Root>
                    )}
                  </Stack>
                </Dialog.Body>

                <Dialog.Footer
                  px="6"
                  py="4"
                  borderTopWidth="1px"
                  justifyContent="flex-end"
                  gap="3"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={isSubmitting}
                    onClick={() => handleFormOpenChange(false)}
                  >
                    {t.common.cancel}
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    loading={isSubmitting}
                    disabled={hasNoSelectableUnits}
                  >
                    {editingProduct ? t.common.save : t.products.createButton}
                  </Button>
                </Dialog.Footer>
              </form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <ProductPackUnitsDialog
        product={activePackProduct}
        onClose={() => setPackDialogProductId(null)}
      />

      <ConfirmDialog
        open={!!productToDelete}
        onOpenChange={(open) => {
          if (!open) setProductToDelete(null);
        }}
        title={t.products.deleteModalTitle}
        description={
          productToDelete
            ? formatMessage(t.products.deleteConfirmText, {
                name: getLocalizedName(
                  productToDelete.name,
                  productToDelete.nameBn,
                  language,
                ),
              })
            : ""
        }
        cancelLabel={t.common.cancel}
        confirmLabel={t.common.delete}
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </Stack>
  );
}
