"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Box,
  Button,
  chakra,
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
import { SearchX, SquarePen, Trash2, X } from "lucide-react";
import {
  createCustomer,
  deleteCustomer,
  updateCustomer,
} from "@/server/customers";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
  getLocalizedOptionalText,
} from "@/lib/i18n";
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
  addressBn: string;
}

export function CustomersManager({
  initialCustomers,
  initialNextCursor,
  initialHasMore,
  markets,
  query,
  selectedMarketId,
}: {
  initialCustomers: CustomerRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  markets: MarketOption[];
  query: string;
  selectedMarketId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, t } = useLanguage();
  const [, startTransition] = useTransition();

  const filterKey = `${query}|${selectedMarketId}`;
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
      market: selectedMarketId,
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(
    null,
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<CustomerRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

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
        addressBn: z.string().trim().max(500, t.validation.addressBnMax),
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
      marketId: markets[0]?.id ?? "",
      name: "",
      nameBn: "",
      phone: "",
      email: "",
      address: "",
      addressBn: "",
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
      marketId: selectedMarketId || markets[0]?.id || "",
      name: "",
      nameBn: "",
      phone: "",
      email: "",
      address: "",
      addressBn: "",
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
      addressBn: item.addressBn ?? "",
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

  const hasFilters = query.length > 0 || selectedMarketId.length > 0;
  const hasNoSelectableMarkets = markets.length === 0;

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
          label: displayName,
          keywords: getAlternateNameKeyword(
            market.name,
            market.nameBn,
            language,
          ),
        };
      }),
    [language, markets],
  );

  const selectableMarketItems = filterMarketItems;

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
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
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedCustomers.length === 0 ? (
                <TableEmptyRow
                  colSpan={5}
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
                      <Text textStyle="lg" color="fg.muted">
                        {getLocalizedName(
                          item.marketName,
                          item.marketNameBn,
                          language,
                        )}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text textStyle="lg" color="fg.muted">
                        {item.phone || "—"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell maxW="xs">
                      <Text textStyle="lg" color="fg.muted" lineClamp={2}>
                        {getLocalizedOptionalText(
                          item.address,
                          item.addressBn,
                          language,
                        ) || "—"}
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
        scrollBehavior="inside"
        size="lg"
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
                    {hasNoSelectableMarkets && (
                      <Alert.Root status="warning" size="md">
                        <Alert.Indicator />
                        <Alert.Title textStyle="sm">
                          {t.customers.noActiveMarketsWarning}
                        </Alert.Title>
                      </Alert.Root>
                    )}

                    <Field.Root required invalid={!!errors.marketId}>
                      <Field.Label textStyle="md">
                        {t.customers.marketLabel}
                        <Field.RequiredIndicator />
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

                    <SimpleGrid
                      columns={{ base: 1, sm: 2 }}
                      gap="4"
                      alignItems="start"
                    >
                      <Field.Root required invalid={!!errors.name}>
                        <Field.Label textStyle="md">
                          {t.customers.nameLabel}
                          <Field.RequiredIndicator />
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
                        <Field.ErrorText textStyle="sm">
                          {errors.nameBn?.message}
                        </Field.ErrorText>
                      </Field.Root>
                    </SimpleGrid>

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

                    <SimpleGrid
                      columns={{ base: 1, sm: 2 }}
                      gap="4"
                      alignItems="start"
                    >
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

                      <Field.Root invalid={!!errors.addressBn}>
                        <Field.Label textStyle="md">
                          {t.customers.addressBnLabel}
                        </Field.Label>
                        <Textarea
                          size="lg"
                          rows={2}
                          placeholder={t.customers.addressBnPlaceholder}
                          {...register("addressBn")}
                        />
                        <Field.ErrorText textStyle="sm">
                          {errors.addressBn?.message}
                        </Field.ErrorText>
                      </Field.Root>
                    </SimpleGrid>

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
                  <Button
                    type="submit"
                    size="lg"
                    loading={isSubmitting}
                    disabled={hasNoSelectableMarkets}
                  >
                    {editingCustomer ? t.common.save : t.customers.createButton}
                  </Button>
                </Dialog.Footer>
              </chakra.form>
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
