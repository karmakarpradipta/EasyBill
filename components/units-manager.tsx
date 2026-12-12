"use client";

import { useMemo, useState } from "react";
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
  Switch,
  Table,
  Text,
} from "@chakra-ui/react";
import { Archive, ArchiveRestore, SearchX, SquarePen, Trash2, X } from "lucide-react";
import {
  createUnit,
  deleteUnit,
  setUnitActive,
  updateUnit,
} from "@/server/units";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import type { ListStatusFilter } from "@/lib/pagination";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import type { UnitRow } from "@/lib/master-lists-query";

export type { UnitRow };

interface UnitFormValues {
  name: string;
  symbol: string;
  nameBn: string;
  allowDecimal: boolean;
}

export function UnitsManager({
  initialUnits,
  initialNextCursor,
  initialHasMore,
  query,
  status,
}: {
  initialUnits: UnitRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  query: string;
  status: ListStatusFilter;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const filterKey = `${query}|${status}`;
  const {
    items: loadedUnits,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<UnitRow>({
    initialItems: initialUnits,
    initialNextCursor,
    initialHasMore,
    filterKey,
    apiPath: "/api/units",
    queryParams: {
      q: query,
      status: status === "all" ? "" : status,
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [unitToDelete, setUnitToDelete] = useState<UnitRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validation.unitNameRequired)
          .max(80, t.validation.unitNameMax),
        symbol: z.string().trim().max(20, t.validation.unitSymbolMax),
        nameBn: z.string().trim().max(150, t.validation.nameBnMax),
        allowDecimal: z.boolean(),
      }),
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UnitFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      symbol: "",
      nameBn: "",
      allowDecimal: false,
    },
  });

  function openCreateModal() {
    setEditingUnit(null);
    setFormError(null);
    reset({ name: "", symbol: "", nameBn: "", allowDecimal: false });
    setIsFormOpen(true);
  }

  function openEditModal(item: UnitRow) {
    setEditingUnit(item);
    setFormError(null);
    reset({
      name: item.name,
      symbol: item.symbol ?? "",
      nameBn: item.nameBn ?? "",
      allowDecimal: item.allowDecimal,
    });
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (isSubmitting) return;
    setIsFormOpen(open);
    if (!open) {
      setEditingUnit(null);
      setFormError(null);
    }
  }

  async function onSubmit(values: UnitFormValues) {
    setFormError(null);
    const result = editingUnit
      ? await updateUnit({ id: editingUnit.id, ...values })
      : await createUnit(values);

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.units.saveFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: editingUnit ? t.units.updatedToast : t.units.createdToast,
      type: "success",
    });
    setIsFormOpen(false);
    setEditingUnit(null);
    router.refresh();
  }

  async function handleToggleActive(item: UnitRow) {
    setTogglingId(item.id);
    const result = await setUnitActive({
      id: item.id,
      isActive: !item.isActive,
    });
    setTogglingId(null);

    if (!result.success) {
      toaster.create({
        title: t.units.statusFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: item.isActive ? t.units.archivedToast : t.units.restoredToast,
      type: "success",
    });
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!unitToDelete) return;
    setIsDeleting(true);
    const result = await deleteUnit(unitToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      toaster.create({
        title: t.units.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.units.deletedToast,
      type: "success",
    });
    setUnitToDelete(null);
    router.refresh();
  }

  const hasFilters = query.length > 0 || status !== "all";

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        status={status}
        searchPlaceholder={t.units.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={openCreateModal}
      />

      <Stack gap="4">
        <Table.ScrollArea p="px">
          <Table.Root size="lg" variant="outline" interactive stickyHeader bg="bg.panel">
          <Table.Header bg="bg.emphasized">
            <Table.Row>
              <Table.ColumnHeader>{t.units.colUnit}</Table.ColumnHeader>
              <Table.ColumnHeader>{t.units.colSymbol}</Table.ColumnHeader>
              <Table.ColumnHeader>{t.units.colDecimal}</Table.ColumnHeader>
              <Table.ColumnHeader>{t.common.status}</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">
                {t.common.actions}
              </Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loadedUnits.length === 0 ? (
              <TableEmptyRow
                colSpan={5}
                icon={hasFilters ? <SearchX /> : undefined}
                message={hasFilters ? t.units.emptyFiltered : t.units.emptyDefault}
              />
            ) : (
              loadedUnits.map((item) => {
                return (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <Text fontWeight="medium" textStyle="lg">
                        {getLocalizedName(item.name, item.nameBn, language)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text textStyle="lg" color="fg.muted">
                        {item.symbol || "—"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge
                        colorPalette={item.allowDecimal ? "blue" : "gray"}
                        size="lg"
                      >
                        {item.allowDecimal
                          ? t.units.decimalAllowed
                          : t.units.decimalWholeOnly}
                      </Badge>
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
                          onClick={() => setUnitToDelete(item)}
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
          itemCount={loadedUnits.length}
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
            <Dialog.Content rounded="xl">
              <Dialog.Header
                px="6"
                py="4"
                borderBottomWidth="1px"
                alignItems="center"
                justifyContent="space-between"
              >
                <Dialog.Title textStyle="xl">
                  {editingUnit
                    ? t.units.editModalTitle
                    : t.units.createModalTitle}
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
                    <Field.Root invalid={!!errors.name}>
                      <Field.Label textStyle="md">
                        {t.units.nameLabel}
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.units.namePlaceholder}
                        {...register("name")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.name?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root invalid={!!errors.symbol}>
                      <Field.Label textStyle="md">
                        {t.units.symbolLabel}
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.units.symbolPlaceholder}
                        {...register("symbol")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.symbol?.message}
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

                    <Controller
                      control={control}
                      name="allowDecimal"
                      render={({ field }) => (
                        <Switch.Root
                          checked={field.value}
                          onCheckedChange={({ checked }) =>
                            field.onChange(checked)
                          }
                          size="lg"
                        >
                          <Switch.HiddenInput />
                          <Switch.Control />
                          <Switch.Label textStyle="sm">
                            {t.units.allowDecimalLabel}
                          </Switch.Label>
                        </Switch.Root>
                      )}
                    />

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
                  <Button type="submit" size="lg" loading={isSubmitting}>
                    {editingUnit ? t.common.save : t.units.createButton}
                  </Button>
                </Dialog.Footer>
              </form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={!!unitToDelete}
        onOpenChange={(open) => {
          if (!open) setUnitToDelete(null);
        }}
        title={t.units.deleteModalTitle}
        description={
          unitToDelete
            ? unitToDelete.productCount > 0
              ? formatMessage(t.units.deleteCascadeConfirmText, {
                  name: getLocalizedName(
                    unitToDelete.name,
                    unitToDelete.nameBn,
                    language,
                  ),
                  count: unitToDelete.productCount,
                })
              : formatMessage(t.units.deleteConfirmText, {
                  name: getLocalizedName(
                    unitToDelete.name,
                    unitToDelete.nameBn,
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
