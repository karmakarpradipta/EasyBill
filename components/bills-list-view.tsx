"use client";

import {
  useMemo,
  useState,
  useTransition,
} from "react";
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ActionBar,
  Box,
  Button,
  Checkbox,
  CloseButton,
  IconButton,
  Link,
  Menu,
  Portal,
  Spinner,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import {
  Download,
  EllipsisVertical,
  Eye,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  SearchX,
  SquarePen,
  Trash2,
} from "lucide-react";
import {
  getBillPdfData,
  getBillsBatchPdfData,
  permanentDeleteBills,
  restoreBill,
  restoreBills,
  softDeleteBill,
  softDeleteBills,
} from "@/server/bills";
import type { BillFilterMarket, BillListRow } from "@/lib/bills-query";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
} from "@/lib/i18n";
import { formatInr } from "@/lib/money";
import {
  getSafePdfFilename,
  openPdfBlobInTab,
  triggerPdfDownload,
} from "@/lib/pdf/browser-actions";
import { useLanguage } from "@/components/language-provider";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SingleDatePicker } from "@/components/ui/date-picker";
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

export type BillsListMode = "active" | "trash";

type ConfirmModalState =
  | { kind: "soft-delete-single"; bill: BillListRow }
  | { kind: "soft-delete-bulk"; ids: string[] }
  | { kind: "permanent-delete-single"; bill: BillListRow }
  | { kind: "permanent-delete-bulk"; ids: string[] }
  | null;

export function BillsListView({
  mode,
  initialBills,
  initialNextCursor,
  initialHasMore,
  markets,
  query,
  deliveryDate,
  selectedMarketId,
}: {
  mode: BillsListMode;
  initialBills: BillListRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  markets: BillFilterMarket[];
  query: string;
  deliveryDate: string;
  selectedMarketId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { language, t } = useLanguage();
  const [, startTransition] = useTransition();

  const isTrash = mode === "trash";
  const filterKey = `${mode}|${query}|${deliveryDate}|${selectedMarketId}`;

  const {
    items: loadedBills,
    setItems: setLoadedBills,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<BillListRow>({
    initialItems: initialBills,
    initialNextCursor,
    initialHasMore,
    filterKey,
    apiPath: "/api/bills",
    queryParams: {
      q: query,
      date: deliveryDate,
      market: selectedMarketId,
      ...(isTrash ? { trashed: "1" } : {}),
    },
    loadMoreFailedTitle: t.bills.loadMoreFailedTitle,
  });

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setSelectedIds(new Set());
  }

  const [confirmState, setConfirmState] = useState<ConfirmModalState>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [downloadingBillId, setDownloadingBillId] = useState<string | null>(
    null,
  );
  const [isPrintingBatch, setIsPrintingBatch] = useState(false);

  async function handleDownloadBillPdf(billId: string) {
    if (downloadingBillId) return;
    setDownloadingBillId(billId);
    try {
      const [result, { generateBillPdfBlob }] = await Promise.all([
        getBillPdfData(billId),
        import("@/lib/pdf/client-pdf"),
      ]);
      if (!result.success) {
        toaster.create({
          title: t.common.pdfFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      const blob = await generateBillPdfBlob(
        result.bill,
        result.businessProfile,
      );
      triggerPdfDownload(blob, getSafePdfFilename(result.bill.billNumber));
    } catch (error) {
      toaster.create({
        title: t.common.pdfFailedTitle,
        description:
          error instanceof Error ? error.message : t.common.pdfFailedDefault,
        type: "error",
      });
    } finally {
      setDownloadingBillId(null);
    }
  }

  function replaceSearchParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
    }
    params.delete("page");
    const qs = params.toString();

    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    });
  }

  function removeBillsLocally(idsToRemove: string[]) {
    const removeSet = new Set(idsToRemove);
    setLoadedBills((prev) => prev.filter((item) => !removeSet.has(item.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      idsToRemove.forEach((id) => next.delete(id));
      return next;
    });
  }

  async function handleConfirmModal() {
    if (!confirmState) return;
    setIsMutating(true);

    if (confirmState.kind === "soft-delete-single") {
      const res = await softDeleteBill(confirmState.bill.id);
      setIsMutating(false);
      if (!res.success) {
        toaster.create({
          title: t.bills.deleteFailedTitle,
          description: res.message,
          type: "error",
        });
        return;
      }
      toaster.create({ title: t.bills.deletedToast, type: "success" });
      removeBillsLocally([confirmState.bill.id]);
      setConfirmState(null);
      router.refresh();
      return;
    }

    if (confirmState.kind === "soft-delete-bulk") {
      const res = await softDeleteBills(confirmState.ids);
      setIsMutating(false);
      if (!res.success) {
        toaster.create({
          title: t.bills.deleteFailedTitle,
          description: res.message,
          type: "error",
        });
        return;
      }
      toaster.create({
        title: formatMessage(t.bills.bulkDeletedToast, { count: res.count }),
        type: "success",
      });
      removeBillsLocally(confirmState.ids);
      setConfirmState(null);
      router.refresh();
      return;
    }

    const targetIds =
      confirmState.kind === "permanent-delete-single"
        ? [confirmState.bill.id]
        : confirmState.ids;
    const res = await permanentDeleteBills(targetIds);
    setIsMutating(false);

    if (!res.success) {
      toaster.create({
        title: t.bills.permanentDeleteFailedTitle,
        description: res.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title:
        targetIds.length === 1
          ? t.bills.permanentDeletedToast
          : formatMessage(t.bills.bulkPermanentDeletedToast, {
              count: res.count,
            }),
      type: "success",
    });
    removeBillsLocally(targetIds);
    setConfirmState(null);
    router.refresh();
  }

  async function handleRestoreSingle(item: BillListRow) {
    setRestoringId(item.id);
    const res = await restoreBill(item.id);
    setRestoringId(null);

    if (!res.success) {
      toaster.create({
        title: t.bills.restoreFailedTitle,
        description: res.message,
        type: "error",
      });
      return;
    }

    toaster.create({ title: t.bills.restoredToast, type: "success" });
    removeBillsLocally([item.id]);
    router.refresh();
  }

  async function handleRestoreSelected() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setIsMutating(true);
    const res = await restoreBills(ids);
    setIsMutating(false);

    if (!res.success) {
      toaster.create({
        title: t.bills.restoreFailedTitle,
        description: res.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: formatMessage(t.bills.bulkRestoredToast, { count: res.count }),
      type: "success",
    });
    removeBillsLocally(ids);
    router.refresh();
  }

  function getOrderedSelectedIds(): string[] {
    const inTableOrder = loadedBills
      .filter((bill) => selectedIds.has(bill.id))
      .map((bill) => bill.id);
    if (inTableOrder.length === selectedIds.size) {
      return inTableOrder;
    }
    const seen = new Set(inTableOrder);
    const remaining = Array.from(selectedIds).filter((id) => !seen.has(id));
    return [...inTableOrder, ...remaining];
  }

  function handleGenerateLoadsheet() {
    const ids = getOrderedSelectedIds();
    if (ids.length === 0) return;

    const loadedBillMap = new Map(loadedBills.map((bill) => [bill.id, bill]));
    if (ids.some((id) => !loadedBillMap.has(id))) {
      toaster.create({
        title: t.loadsheet.singleDateOnlyError,
        type: "error",
      });
      return;
    }

    const selectedDateSet = new Set(
      ids.map((id) => loadedBillMap.get(id)!.deliveryDate),
    );
    if (selectedDateSet.size > 1) {
      toaster.create({
        title: t.loadsheet.singleDateOnlyError,
        type: "error",
      });
      return;
    }

    const singleDate = Array.from(selectedDateSet)[0] || deliveryDate || "";
    const params = new URLSearchParams();
    if (singleDate) {
      params.set("date", singleDate);
    }
    params.set("ids", ids.join(","));
    router.push(`/dashboard/bills/loadsheet?${params.toString()}`);
  }

  async function handlePrintBills() {
    if (isPrintingBatch) return;
    const ids = getOrderedSelectedIds();
    if (ids.length === 0) return;

    const popup = window.open("", "_blank");
    setIsPrintingBatch(true);
    try {
      const [result, { generateBillsBatchPdfBlob }] = await Promise.all([
        getBillsBatchPdfData(ids),
        import("@/lib/pdf/client-pdf"),
      ]);
      if (!result.success) {
        popup?.close();
        toaster.create({
          title: t.common.pdfFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      const blob = await generateBillsBatchPdfBlob(
        result.bills,
        result.businessProfile,
      );
      const filename =
        result.bills.length === 1
          ? getSafePdfFilename(result.bills[0].billNumber)
          : `bills-batch-${result.bills.length}.pdf`;
      openPdfBlobInTab(blob, popup, filename);
    } catch (error) {
      popup?.close();
      toaster.create({
        title: t.common.pdfFailedTitle,
        description:
          error instanceof Error ? error.message : t.common.pdfFailedDefault,
        type: "error",
      });
    } finally {
      setIsPrintingBatch(false);
    }
  }

  function toggleRowSelection(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  const loadedIds = useMemo(
    () => loadedBills.map((bill) => bill.id),
    [loadedBills],
  );
  const selectedLoadedCount = useMemo(
    () => loadedIds.filter((id) => selectedIds.has(id)).length,
    [loadedIds, selectedIds],
  );
  const allLoadedSelected =
    loadedIds.length > 0 && selectedLoadedCount === loadedIds.length;
  const someLoadedSelected =
    selectedLoadedCount > 0 && selectedLoadedCount < loadedIds.length;

  function toggleSelectAll(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        loadedIds.forEach((id) => next.add(id));
      } else {
        loadedIds.forEach((id) => next.delete(id));
      }
      return next;
    });
  }

  const hasFilters =
    query.length > 0 ||
    deliveryDate.length > 0 ||
    selectedMarketId.length > 0;

  const marketItems = useMemo<SearchableComboboxItem[]>(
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

  const confirmDialogCopy = (() => {
    if (!confirmState) {
      return { title: "", description: "", confirmLabel: "" };
    }
    switch (confirmState.kind) {
      case "soft-delete-single":
        return {
          title: t.bills.deleteModalTitle,
          description: formatMessage(t.bills.deleteConfirmText, {
            billNumber: confirmState.bill.billNumber,
          }),
          confirmLabel: t.common.delete,
        };
      case "soft-delete-bulk":
        return {
          title: t.bills.bulkDeleteModalTitle,
          description: formatMessage(t.bills.bulkDeleteConfirmText, {
            count: confirmState.ids.length,
          }),
          confirmLabel: t.common.delete,
        };
      case "permanent-delete-single":
        return {
          title: t.bills.permanentDeleteModalTitle,
          description: formatMessage(t.bills.permanentDeleteConfirmSingleText, {
            billNumber: confirmState.bill.billNumber,
          }),
          confirmLabel: t.bills.permanentDeleteButton,
        };
      case "permanent-delete-bulk":
        return {
          title: t.bills.permanentDeleteModalTitle,
          description: formatMessage(t.bills.permanentDeleteConfirmBulkText, {
            count: confirmState.ids.length,
          }),
          confirmLabel: t.bills.permanentDeleteButton,
        };
    }
  })();

  const colSpan = isTrash ? 8 : 7;

  return (
    <Stack gap="6" pb={selectedIds.size > 0 ? "20" : undefined}>
      <ListToolbar
        initialQuery={query}
        hasExtraFilters={
          deliveryDate.length > 0 ||
          selectedMarketId.length > 0
        }
        extraParamKeysToClear={["date", "market"]}
        extraFilters={
          <>
            <Box w={{ base: "full", sm: "52", xl: "56" }} maxW="full">
              <SingleDatePicker
                value={deliveryDate}
                onValueChange={(nextDate) =>
                  replaceSearchParams({ date: nextDate })
                }
                placeholder={t.bills.selectDatePlaceholder}
                clearable
                inputBg="bg.panel"
                ariaLabel={t.bills.colDate}
              />
            </Box>
            {markets.length > 0 && (
              <Box w={{ base: "full", sm: "48", xl: "52" }}>
                <SearchableCombobox
                  items={marketItems}
                  value={selectedMarketId}
                  onValueChange={(nextMarket) =>
                    replaceSearchParams({ market: nextMarket })
                  }
                  placeholder={t.bills.allMarketsOption}
                  emptyLabel={t.customers.noMarketsFound}
                  inputBg="bg.panel"
                  ariaLabel={t.bills.allMarketsOption}
                />
              </Box>
            )}
          </>
        }
        searchPlaceholder={t.bills.searchPlaceholder}
        flexibleSearch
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
                <Table.ColumnHeader w="12">
                  <Checkbox.Root
                    size="md"
                    checked={
                      allLoadedSelected
                        ? true
                        : someLoadedSelected
                          ? "indeterminate"
                          : false
                    }
                    disabled={loadedBills.length === 0}
                    onCheckedChange={(details) =>
                      toggleSelectAll(details.checked === true)
                    }
                    aria-label={t.bills.selectAllAria}
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                  </Checkbox.Root>
                </Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colBillNo}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colDate}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colCustomer}</Table.ColumnHeader>
                <Table.ColumnHeader>{t.bills.colMarket}</Table.ColumnHeader>
                {isTrash && (
                  <Table.ColumnHeader>{t.bills.colDeletedAt}</Table.ColumnHeader>
                )}
                <Table.ColumnHeader textAlign="end">
                  {t.bills.colTotal}
                </Table.ColumnHeader>
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedBills.length === 0 ? (
                <TableEmptyRow
                  colSpan={colSpan}
                  icon={hasFilters ? <SearchX /> : undefined}
                  message={
                    hasFilters
                      ? t.bills.emptyFiltered
                      : isTrash
                        ? t.bills.trashEmptyDefault
                        : t.bills.emptyDefault
                  }
                />
              ) : (
                loadedBills.map((item) => {
                  const isSelected = selectedIds.has(item.id);
                  return (
                    <Table.Row
                      key={item.id}
                      data-selected={isSelected ? "" : undefined}
                    >
                      <Table.Cell>
                        <Checkbox.Root
                          size="md"
                          checked={isSelected}
                          onCheckedChange={(details) =>
                            toggleRowSelection(
                              item.id,
                              details.checked === true,
                            )
                          }
                          aria-label={formatMessage(t.bills.selectBillAria, {
                            billNumber: item.billNumber,
                          })}
                        >
                          <Checkbox.HiddenInput />
                          <Checkbox.Control />
                        </Checkbox.Root>
                      </Table.Cell>
                      <Table.Cell>
                        <Link
                          asChild
                          fontWeight="semibold"
                          textStyle="lg"
                          color="fg"
                        >
                          <NextLink href={`/dashboard/bills/${item.id}`}>
                            {item.billNumber}
                          </NextLink>
                        </Link>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" color="fg.muted">
                          {item.deliveryDateLabel}
                        </Text>
                      </Table.Cell>
                      <Table.Cell>
                        <Stack gap="0.5">
                          <Text fontWeight="medium" textStyle="lg">
                            {item.customerName}
                          </Text>
                        </Stack>
                      </Table.Cell>
                      <Table.Cell>
                        <Text textStyle="lg" color="fg.muted">
                          {item.marketName}
                        </Text>
                      </Table.Cell>
                      {isTrash && (
                        <Table.Cell>
                          <Text textStyle="md" color="fg.muted">
                            {item.deletedAtLabel ?? "—"}
                          </Text>
                        </Table.Cell>
                      )}
                      <Table.Cell textAlign="end">
                        <Text fontWeight="semibold" textStyle="lg">
                          {formatInr(item.totalAmount)}
                        </Text>
                      </Table.Cell>
                      <Table.Cell textAlign="end">
                        <Menu.Root positioning={{ placement: "bottom-end" }}>
                          <Tooltip content={t.common.actions}>
                            <Box as="span" display="inline-flex">
                              <Menu.Trigger asChild>
                                <IconButton
                                  type="button"
                                  variant="ghost"
                                  size="md"
                                  aria-label={t.common.actions}
                                  disabled={
                                    restoringId === item.id ||
                                    downloadingBillId === item.id
                                  }
                                >
                                  {restoringId === item.id ||
                                  downloadingBillId === item.id ? (
                                    <Spinner size="xs" />
                                  ) : (
                                    <EllipsisVertical size={16} />
                                  )}
                                </IconButton>
                              </Menu.Trigger>
                            </Box>
                          </Tooltip>
                          <Portal>
                            <Menu.Positioner>
                              <Menu.Content
                                minW="48"
                                bg={{ _light: "white", _dark: "gray.900" }}
                                color="fg"
                                borderWidth="1px"
                                borderColor="border"
                                shadow="lg"
                              >
                                <Menu.Item
                                  value="view"
                                  asChild
                                  textStyle="sm"
                                  py="2"
                                  px="3"
                                  _highlighted={{
                                    bg: {
                                      _light: "gray.100",
                                      _dark: "gray.800",
                                    },
                                  }}
                                >
                                  <NextLink
                                    href={`/dashboard/bills/${item.id}`}
                                  >
                                    <Eye size={16} />
                                    {t.bills.viewPrint}
                                  </NextLink>
                                </Menu.Item>

                                {!isTrash ? (
                                  <>
                                    <Menu.Item
                                      value="download"
                                      disabled={downloadingBillId !== null}
                                      onClick={() =>
                                        void handleDownloadBillPdf(item.id)
                                      }
                                      textStyle="sm"
                                      py="2"
                                      px="3"
                                      _highlighted={{
                                        bg: {
                                          _light: "gray.100",
                                          _dark: "gray.800",
                                        },
                                      }}
                                    >
                                      <Download size={16} />
                                      {t.bills.downloadPdf}
                                    </Menu.Item>

                                    <Menu.Item
                                      value="edit"
                                      asChild
                                      textStyle="sm"
                                      py="2"
                                      px="3"
                                      _highlighted={{
                                        bg: {
                                          _light: "gray.100",
                                          _dark: "gray.800",
                                        },
                                      }}
                                    >
                                      <NextLink
                                        href={`/dashboard/bills/${item.id}/edit`}
                                      >
                                        <SquarePen size={16} />
                                        {t.common.edit}
                                      </NextLink>
                                    </Menu.Item>

                                    <Menu.Separator bg="border" />

                                    <Menu.Item
                                      value="delete"
                                      color="fg.error"
                                      textStyle="sm"
                                      py="2"
                                      px="3"
                                      _highlighted={{
                                        bg: {
                                          _light: "red.50",
                                          _dark: "red.950",
                                        },
                                      }}
                                      onClick={() =>
                                        setConfirmState({
                                          kind: "soft-delete-single",
                                          bill: item,
                                        })
                                      }
                                    >
                                      <Trash2 size={16} />
                                      {t.common.delete}
                                    </Menu.Item>
                                  </>
                                ) : (
                                  <>
                                    <Menu.Item
                                      value="restore"
                                      textStyle="sm"
                                      py="2"
                                      px="3"
                                      disabled={restoringId === item.id}
                                      _highlighted={{
                                        bg: {
                                          _light: "gray.100",
                                          _dark: "gray.800",
                                        },
                                      }}
                                      onClick={() => handleRestoreSingle(item)}
                                    >
                                      <RotateCcw size={16} />
                                      {t.bills.restoreButton}
                                    </Menu.Item>

                                    <Menu.Separator bg="border" />

                                    <Menu.Item
                                      value="permanent-delete"
                                      color="fg.error"
                                      textStyle="sm"
                                      py="2"
                                      px="3"
                                      _highlighted={{
                                        bg: {
                                          _light: "red.50",
                                          _dark: "red.950",
                                        },
                                      }}
                                      onClick={() =>
                                        setConfirmState({
                                          kind: "permanent-delete-single",
                                          bill: item,
                                        })
                                      }
                                    >
                                      <Trash2 size={16} />
                                      {t.bills.permanentDeleteButton}
                                    </Menu.Item>
                                  </>
                                )}
                              </Menu.Content>
                            </Menu.Positioner>
                          </Portal>
                        </Menu.Root>
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>

        <InfiniteScrollFooter
          itemCount={loadedBills.length}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          sentinelRef={sentinelRef}
          onLoadMore={() => void loadMore()}
          loadingLabel={t.bills.loadingMore}
          loadMoreLabel={t.bills.loadMoreButton}
          allLoadedTemplate={t.bills.allLoadedCount}
        />
      </Stack>

      <ActionBar.Root
        open={selectedIds.size > 0}
        closeOnInteractOutside={false}
        onOpenChange={(details) => {
          if (!details.open) {
            setSelectedIds(new Set());
          }
        }}
      >
        <Portal>
          <ActionBar.Positioner>
            <ActionBar.Content
              flexWrap="wrap"
              maxW="calc(100vw - 2rem)"
              justifyContent="center"
              gap="2"
            >
              <ActionBar.SelectionTrigger>
                {formatMessage(t.bills.selectedCountLabel, {
                  count: selectedIds.size,
                })}
              </ActionBar.SelectionTrigger>
              <ActionBar.Separator />

              {!isTrash ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    bg={{ _light: "gray.950", _dark: "black" }}
                    color="white"
                    borderWidth="1px"
                    borderColor={{ _light: "transparent", _dark: "gray.700" }}
                    _hover={{ bg: "gray.800" }}
                    onClick={handleGenerateLoadsheet}
                  >
                    <FileSpreadsheet size={16} />
                    {t.bills.loadsheetButton}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={isPrintingBatch}
                    disabled={isPrintingBatch}
                    onClick={() => void handlePrintBills()}
                  >
                    <Printer size={16} />
                    {t.bills.printButton}
                  </Button>
                  <Tooltip content={t.common.delete}>
                    <IconButton
                      type="button"
                      size="sm"
                      colorPalette="red"
                      aria-label={t.common.delete}
                      onClick={() =>
                        setConfirmState({
                          kind: "soft-delete-bulk",
                          ids: getOrderedSelectedIds(),
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </Tooltip>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={isMutating && !confirmState}
                    onClick={handleRestoreSelected}
                  >
                    <RotateCcw size={16} />
                    {t.bills.restoreSelectedButton}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    colorPalette="red"
                    onClick={() =>
                      setConfirmState({
                        kind: "permanent-delete-bulk",
                        ids: getOrderedSelectedIds(),
                      })
                    }
                  >
                    <Trash2 size={16} />
                    {t.bills.permanentDeleteButton}
                  </Button>
                </>
              )}

              <Tooltip content={t.common.close}>
                <ActionBar.CloseTrigger asChild>
                  <CloseButton size="sm" aria-label={t.common.close} />
                </ActionBar.CloseTrigger>
              </Tooltip>
            </ActionBar.Content>
          </ActionBar.Positioner>
        </Portal>
      </ActionBar.Root>

      <ConfirmDialog
        open={!!confirmState}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmDialogCopy.title}
        description={confirmDialogCopy.description}
        cancelLabel={t.common.cancel}
        confirmLabel={confirmDialogCopy.confirmLabel}
        loading={isMutating}
        onConfirm={handleConfirmModal}
      />
    </Stack>
  );
}
