"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Badge,
  Box,
  Button,
  Dialog,
  Field,
  HStack,
  IconButton,
  Input,
  Portal,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { Pin, PinOff, SearchX, SquarePen, Trash2, X } from "lucide-react";
import {
  createCustomer,
  deleteCustomer,
  setCustomerActive,
  updateCustomer,
} from "@/server/customers";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
} from "@/lib/i18n";
import type { ListStatusFilter } from "@/lib/pagination";
import { useLanguage } from "@/components/language-provider";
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
import { Tooltip } from "@/components/ui/tooltip";
import type { CustomerRow, MarketOption } from "@/lib/master-lists-query";

export type { CustomerRow, MarketOption };

interface CustomerFormValues {
  marketId: string;
  name: string;
  nameBn: string;
  phone: string;
  email: string;
  address: string;
}

export function CustomersManager({
  initialCustomers,
  initialNextCursor,
  initialHasMore,
  markets,
  query,
  status,
  selectedMarketId,
}: {
  initialCustomers: CustomerRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  markets: MarketOption[];
  query: string;
  status: ListStatusFilter;
  selectedMarketId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, t } = useLanguage();
  const [, startTransition] = useTransition();

  const filterKey = `${query}|${status}|${selectedMarketId}`;
  const {
    items: loadedCustomers,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<CustomerRow>({
    initialItems: initialCustomers,
    initialNextCursor,
    initialHasMore,
    filterKey,
    apiPath: "/api/customers",
    queryParams: {
      q: query,
      status: status === "all" ? "" : status,
      market: selectedMarketId,
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<CustomerRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  const activeMarkets = useMemo(
    () => markets.filter((item) => item.isActive),
    [markets],
  );

  const selectableMarkets = useMemo(() => {
    if (!editingCustomer) return activeMarkets;
    const hasCurrent = activeMarkets.some(
      (item) => item.id === editingCustomer.marketId,
    );
    if (hasCurrent) return activeMarkets;

    const currentArchived = markets.find(
      (item) => item.id === editingCustomer.marketId,
    );
    return currentArchived ? [currentArchived, ...activeMarkets] : activeMarkets;
  }, [activeMarkets, editingCustomer, markets]);

  const schema = useMemo(
    () =>
      z.object({
        marketId: z.string().min(1, t.validation.marketRequired),
        name: z
          .string()
          .trim()
          .min(1, t.validation.customerNameRequired)
          .max(150, t.validation.customerNameMax),
        nameBn: z.string().trim().max(150, t.validation.nameBnMax),
        phone: z.string().trim().max(40, t.validation.phoneMax),
        email: z
          .string()
          .trim()
          .refine(
            (val) =>
              val.length === 0 || z.string().email().safeParse(val).success,
            t.validation.invalidEmail,
          ),
        address: z.string().trim().max(500, t.validation.addressMax),
      }),
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      marketId: activeMarkets[0]?.id ?? "",
      name: "",
      nameBn: "",
      phone: "",
      email: "",
      address: "",
    },
  });

  function updateMarketFilter(nextMarketId: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextMarketId) {
      params.set("market", nextMarketId);
    } else {
      params.delete("market");
    }
    params.delete("page");
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function openCreateModal() {
    setEditingCustomer(null);
    setFormError(null);
    reset({
      marketId: selectedMarketId || activeMarkets[0]?.id || "",
      name: "",
      nameBn: "",
      phone: "",
      email: "",
      address: "",
    });
    setIsFormOpen(true);
  }

  function openEditModal(item: CustomerRow) {
    setEditingCustomer(item);
    setFormError(null);
    reset({
      marketId: item.marketId,
      name: item.name,
      nameBn: item.nameBn ?? "",
      phone: item.phone ?? "",
      email: item.email ?? "",
      address: item.address ?? "",
    });
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    if (isSubmitting) return;
    setIsFormOpen(open);
    if (!open) {
      setEditingCustomer(null);
      setFormError(null);
    }
  }

  async function onSubmit(values: CustomerFormValues) {
    setFormError(null);
    const result = editingCustomer
      ? await updateCustomer({ id: editingCustomer.id, ...values })
      : await createCustomer(values);

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.customers.saveFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: editingCustomer
        ? t.customers.updatedToast
        : t.customers.createdToast,
      type: "success",
    });
    setIsFormOpen(false);
    setEditingCustomer(null);
    router.refresh();
  }

  async function handleToggleActive(item: CustomerRow) {
    setTogglingId(item.id);
    const result = await setCustomerActive({
      id: item.id,
      isActive: !item.isActive,
    });
    setTogglingId(null);

    if (!result.success) {
      toaster.create({
        title: t.customers.statusFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: item.isActive
        ? t.customers.archivedToast
        : t.customers.restoredToast,
      type: "success",
    });
    router.refresh();
  }

  async function handleConfirmDelete() {
    if (!customerToDelete) return;
    setIsDeleting(true);
    const result = await deleteCustomer(customerToDelete.id);
    setIsDeleting(false);

    if (!result.success) {
      toaster.create({
        title: t.customers.deleteFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.customers.deletedToast,
      type: "success",
    });
    setCustomerToDelete(null);
    router.refresh();
  }

  const hasFilters =
    query.length > 0 || status !== "all" || selectedMarketId.length > 0;
  const hasNoSelectableMarkets = selectableMarkets.length === 0;

  const filterMarketItems = useMemo<SearchableComboboxItem[]>(
    () =>
      markets.map((market) => {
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
    [language, markets, t.common.statusArchived],
  );

  const selectableMarketItems = useMemo<SearchableComboboxItem[]>(
    () =>
      selectableMarkets.map((market) => {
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
    [language, selectableMarkets, t.common.statusArchived],
  );

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        status={status}
        statusLabels={{
          all: t.common.filterAll,
          active: t.common.filterActive,
          archived: t.customers.filterDeactive,
        }}
        hasExtraFilters={selectedMarketId.length > 0}
        extraParamKeysToClear={["market"]}
        extraFilters={
          markets.length > 0 ? (
            <Box w={{ base: "full", sm: "56" }}>
              <SearchableCombobox
                items={filterMarketItems}
                value={selectedMarketId}
                onValueChange={updateMarketFilter}
                placeholder={t.customers.allMarketsFilter}
                emptyLabel={t.customers.noMarketsFound}
                inputBg="bg.panel"
                ariaLabel={t.customers.allMarketsFilter}
              />
            </Box>
          ) : undefined
        }
        searchPlaceholder={t.customers.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={openCreateModal}
      />

      <Stack gap="4">
        <Table.ScrollArea p="px">
          <Table.Root
            size="lg"
            variant="outline"
            interactive
            stickyHeader
            bg="bg.panel"
          >
            <Table.Header bg="bg.emphasized">
              <Table.Row>
                <Table.ColumnHeader>
                  {t.customers.colCustomer}
                </Table.ColumnHeader>
                <Table.ColumnHeader>{t.customers.colMarket}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.customers.colPhone}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.customers.colAddress}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.common.status}</Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedCustomers.length === 0 ? (
                <TableEmptyRow
                  colSpan={6}
                  icon={hasFilters ? <SearchX /> : undefined}
                  message={
                    hasFilters
                      ? t.customers.emptyFiltered
                      : t.customers.emptyDefault
                  }
                />
              ) : (
                loadedCustomers.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <Stack gap="0.5">
                        <Text fontWeight="medium" textStyle="lg">
                          {getLocalizedName(item.name, item.nameBn, language)}
                        </Text>
                        {item.email && (
                          <Text textStyle="xs" color="fg.muted">
                            {item.email}
                          </Text>
                        )}
                      </Stack>
                    </Table.Cell>
                    <Table.Cell>
                      <HStack gap="2">
                        <Text textStyle="lg" color="fg.muted">
                          {getLocalizedName(
                            item.marketName,
                            item.marketNameBn,
                            language,
                          )}
                        </Text>
                        {!item.marketIsActive && (
                          <Badge colorPalette="red" size="lg">
                            {t.common.statusArchived}
                          </Badge>
                        )}
                      </HStack>
                    </Table.Cell>
                    <Table.Cell>
                      <Text textStyle="lg" color="fg.muted">
                        {item.phone || "—"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell maxW="xs">
                      <Text textStyle="lg" color="fg.muted" lineClamp={2}>
                        {item.address || "—"}
                      </Text>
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
                        <Tooltip
                          content={
                            item.isActive ? t.common.archive : t.common.restore
                          }
                        >
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            aria-label={
                              item.isActive ? t.common.archive : t.common.restore
                            }
                            loading={togglingId === item.id}
                            onClick={() => handleToggleActive(item)}
                          >
                            {item.isActive ? (
                              <Pin size={16} />
                            ) : (
                              <PinOff size={16} />
                            )}
                          </IconButton>
                        </Tooltip>
                        <Tooltip content={t.common.delete}>
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="md"
                            colorPalette="red"
                            aria-label={t.common.delete}
                            onClick={() => setCustomerToDelete(item)}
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
          itemCount={loadedCustomers.length}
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
                  {editingCustomer
                    ? t.customers.editModalTitle
                    : t.customers.createModalTitle}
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
                    {hasNoSelectableMarkets && (
                      <Alert.Root status="warning" size="md">
                        <Alert.Indicator />
                        <Alert.Title textStyle="sm">
                          {t.customers.noActiveMarketsWarning}
                        </Alert.Title>
                      </Alert.Root>
                    )}

                    <Field.Root invalid={!!errors.marketId}>
                      <Field.Label textStyle="md">
                        {t.customers.marketLabel}
                      </Field.Label>
                      <Controller
                        name="marketId"
                        control={control}
                        render={({ field }) => (
                          <SearchableCombobox
                            items={selectableMarketItems}
                            value={field.value}
                            onValueChange={field.onChange}
                            placeholder={t.customers.marketPlaceholder}
                            emptyLabel={t.customers.noMarketsFound}
                            disabled={hasNoSelectableMarkets}
                            invalid={!!errors.marketId}
                            portalRef={dialogContentRef}
                          />
                        )}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.marketId?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <Field.Root invalid={!!errors.name}>
                      <Field.Label textStyle="md">
                        {t.customers.nameLabel}
                      </Field.Label>
                      <Input
                        size="lg"
                        type="text"
                        placeholder={t.customers.namePlaceholder}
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
                      <Field.HelperText textStyle="xs">
                        {t.common.nameBnHelper}
                      </Field.HelperText>
                      <Field.ErrorText textStyle="sm">
                        {errors.nameBn?.message}
                      </Field.ErrorText>
                    </Field.Root>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                      <Field.Root invalid={!!errors.phone}>
                        <Field.Label textStyle="md">
                          {t.customers.phoneLabel}
                        </Field.Label>
                        <Input
                          size="lg"
                          type="tel"
                          placeholder={t.customers.phonePlaceholder}
                          {...register("phone")}
                        />
                        <Field.ErrorText textStyle="sm">
                          {errors.phone?.message}
                        </Field.ErrorText>
                      </Field.Root>

                      <Field.Root invalid={!!errors.email}>
                        <Field.Label textStyle="md">
                          {t.customers.emailLabel}
                        </Field.Label>
                        <Input
                          size="lg"
                          type="email"
                          placeholder={t.customers.emailPlaceholder}
                          {...register("email")}
                        />
                        <Field.ErrorText textStyle="sm">
                          {errors.email?.message}
                        </Field.ErrorText>
                      </Field.Root>
                    </SimpleGrid>

                    <Field.Root invalid={!!errors.address}>
                      <Field.Label textStyle="md">
                        {t.customers.addressLabel}
                      </Field.Label>
                      <Textarea
                        size="lg"
                        rows={2}
                        placeholder={t.customers.addressPlaceholder}
                        {...register("address")}
                      />
                      <Field.ErrorText textStyle="sm">
                        {errors.address?.message}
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
                    disabled={hasNoSelectableMarkets}
                  >
                    {editingCustomer ? t.common.save : t.customers.createButton}
                  </Button>
                </Dialog.Footer>
              </form>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={!!customerToDelete}
        onOpenChange={(open) => {
          if (!open) setCustomerToDelete(null);
        }}
        title={t.customers.deleteModalTitle}
        description={
          customerToDelete
            ? customerToDelete.activeBillCount > 0
              ? formatMessage(t.customers.deleteCascadeConfirmText, {
                  name: getLocalizedName(
                    customerToDelete.name,
                    customerToDelete.nameBn,
                    language,
                  ),
                  count: customerToDelete.activeBillCount,
                })
              : formatMessage(t.customers.deleteConfirmText, {
                  name: getLocalizedName(
                    customerToDelete.name,
                    customerToDelete.nameBn,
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
