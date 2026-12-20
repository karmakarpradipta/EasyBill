"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  chakra,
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
import { SearchX, SquarePen, Trash2, X } from "lucide-react";
import {
  createMarket,
  deleteMarket,
  updateMarket,
} from "@/server/markets";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import type { MarketRow } from "@/lib/master-lists-query";

export type { MarketRow };

interface MarketFormValues {
  name: string;
  nameBn: string;
}

export function MarketsManager({
  initialMarkets,
  initialNextCursor,
  initialHasMore,
  query,
}: {
  initialMarkets: MarketRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  query: string;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const filterKey = query;
  const {
    items: loadedMarkets,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<MarketRow>({
    initialItems: initialMarkets,
    initialNextCursor,
    initialHasMore,
    filterKey,
    apiPath: "/api/markets",
    queryParams: {
      q: query,
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMarket, setEditingMarket] = useState<MarketRow | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [marketToDelete, setMarketToDelete] = useState<MarketRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t.validation.marketNameRequired)
          .max(120, t.validation.marketNameMax),
        nameBn: z.string().trim().max(150, t.validation.nameBnMax),
      }),
    [t.validation],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MarketFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", nameBn: "" },
  });

  function openCreateModal() {
    setEditingMarket(null);
    setFormError(null);
    reset({ name: "", nameBn: "" });
    setIsFormOpen(true);
  }

  function openEditModal(item: MarketRow) {
    setEditingMarket(item);
    setFormError(null);
    reset({ name: item.name, nameBn: item.nameBn ?? "" });
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (isSubmitting) return;
    setIsFormOpen(open);
    if (!open) {
      setEditingMarket(null);
      setFormError(null);
    }
  }

  async function onSubmit(values: MarketFormValues) {
    setFormError(null);
    const result = editingMarket
      ? await updateMarket({ id: editingMarket.id, ...values })
      : await createMarket(values);

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.markets.saveFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: editingMarket ? t.markets.updatedToast : t.markets.createdToast,
      type: "success",
    });
    setIsFormOpen(false);
    setEditingMarket(null);
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!marketToDelete) return;
    setIsDeleting(true);
    const result = await deleteMarket(marketToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      toaster.create({
        title: t.markets.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.markets.deletedToast,
      type: "success",
    });
    setMarketToDelete(null);
    router.refresh();
  }

  const hasFilters = query.length > 0;

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        searchPlaceholder={t.markets.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={openCreateModal}
      />

      <Stack gap="4">
        <Table.ScrollArea p="px">
          <Table.Root size="lg" variant="outline" interactive stickyHeader bg="bg.panel">
          <Table.Header bg="bg.emphasized">
            <Table.Row>
              <Table.ColumnHeader>{t.markets.colMarket}</Table.ColumnHeader>
              <Table.ColumnHeader>{t.markets.colCreated}</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">
                {t.common.actions}
              </Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loadedMarkets.length === 0 ? (
              <TableEmptyRow
                colSpan={3}
                icon={hasFilters ? <SearchX /> : undefined}
                message={
                  hasFilters ? t.markets.emptyFiltered : t.markets.emptyDefault
                }
              />
            ) : (
              loadedMarkets.map((item) => (
                <Table.Row key={item.id}>
                  <Table.Cell>
                    <Text fontWeight="medium" textStyle="lg">
                      {getLocalizedName(item.name, item.nameBn, language)}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text textStyle="lg" color="fg.muted">
                      {item.createdLabel}
                    </Text>
                  </Table.Cell>
                  <Table.Cell textAlign="end">
                    <HStack justify="flex-end" gap="1">
                      <Tooltip content={t.common.edit}>
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="md"
                          colorPalette="green"
                          aria-label={t.common.edit}
                          onClick={() => openEditModal(item)}
                        >
                          <SquarePen size={16} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip content={t.common.delete}>
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="md"
                          colorPalette="red"
                          aria-label={t.common.delete}
                          onClick={() => setMarketToDelete(item)}
                        >
                          <Trash2 size={16} />
                        </IconButton>
                      </Tooltip>
                    </HStack>
                  </Table.Cell>
                </Table.Row>
              ))
            )}
          </Table.Body>
        </Table.Root>
        </Table.ScrollArea>

        <InfiniteScrollFooter
          itemCount={loadedMarkets.length}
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
        scrollBehavior="inside"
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
                  {editingMarket
                    ? t.markets.editModalTitle
                    : t.markets.createModalTitle}
                </Dialog.Title>
                <Tooltip content={t.common.close}>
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
                </Tooltip>
              </Dialog.Header>

              <chakra.form
                display="flex"
                flexDirection="column"
                flex="1 1 auto"
                minH="0"
                onSubmit={handleSubmit(onSubmit)}
                noValidate
              >
                <Dialog.Body px="6" py="6">
                  <Stack gap="5">
                    <Field.Root required invalid={!!errors.name}>
                      <Field.Label textStyle="md">
                        {t.markets.nameLabel}
                        <Field.RequiredIndicator />
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.markets.namePlaceholder}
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
                  flexShrink={0}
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
                    {editingMarket ? t.common.save : t.markets.createButton}
                  </Button>
                </Dialog.Footer>
              </chakra.form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={!!marketToDelete}
        onOpenChange={(open) => {
          if (!open) setMarketToDelete(null);
        }}
        title={t.markets.deleteModalTitle}
        description={
          marketToDelete
            ? marketToDelete.activeCustomerCount > 0 ||
              marketToDelete.activeBillCount > 0
              ? formatMessage(t.markets.deleteCascadeConfirmText, {
                  name: getLocalizedName(
                    marketToDelete.name,
                    marketToDelete.nameBn,
                    language,
                  ),
                  customers: marketToDelete.activeCustomerCount,
                  bills: marketToDelete.activeBillCount,
                })
              : formatMessage(t.markets.deleteConfirmText, {
                  name: getLocalizedName(
                    marketToDelete.name,
                    marketToDelete.nameBn,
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
