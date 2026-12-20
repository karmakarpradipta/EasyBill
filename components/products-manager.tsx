"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  HStack,
  IconButton,
  Link,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { IndianRupee, Package, SearchX, SquarePen, Trash2 } from "lucide-react";
import { deleteProduct } from "@/server/products";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import type { ProductRow, UnitOption } from "@/lib/master-lists-query";
import { formatInr } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { ProductFormDialog } from "@/components/product-form-dialog";
import { ProductPackUnitsDialog } from "@/components/product-pack-units-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

export type { ProductRow, UnitOption };

export function ProductsManager({
  initialProducts,
  initialNextCursor,
  initialHasMore,
  units,
  query,
}: {
  initialProducts: ProductRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  units: UnitOption[];
  query: string;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const filterKey = query;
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
    },
  });

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [productToDelete, setProductToDelete] = useState<ProductRow | null>(
    null,
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [packDialogProductId, setPackDialogProductId] = useState<string | null>(
    null,
  );

  const activePackProduct = useMemo(
    () => loadedProducts.find((item) => item.id === packDialogProductId) ?? null,
    [loadedProducts, packDialogProductId],
  );

  function openCreateModal() {
    setEditingProduct(null);
    setIsFormOpen(true);
  }

  function openEditModal(item: ProductRow) {
    setEditingProduct(item);
    setIsFormOpen(true);
  }

  function handleFormOpenChange(open: boolean) {
    setIsFormOpen(open);
    if (!open) {
      setEditingProduct(null);
    }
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

  const hasFilters = query.length > 0;

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        searchPlaceholder={t.products.searchPlaceholder}
        createLabel={t.common.create}
        onCreate={openCreateModal}
        rightActions={
          <Button asChild variant="outline" size="lg">
            <NextLink href="/dashboard/rates">
              <IndianRupee size={18} />
              {t.nav.dailyRates}
            </NextLink>
          </Button>
        }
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
                <Table.ColumnHeader textAlign="end">
                  {t.common.actions}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedProducts.length === 0 ? (
                <TableEmptyRow
                  colSpan={5}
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
                        <Link
                          asChild
                          fontWeight="medium"
                          textStyle="lg"
                          color="fg"
                          _hover={{ textDecoration: "underline" }}
                        >
                          <NextLink href={`/dashboard/products/${item.id}`}>
                            {getLocalizedName(item.name, item.nameBn, language)}
                          </NextLink>
                        </Link>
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
                              onClick={() => setProductToDelete(item)}
                            >
                              <Trash2 size={16} />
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

        <InfiniteScrollFooter
          itemCount={loadedProducts.length}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          sentinelRef={sentinelRef}
          onLoadMore={() => void loadMore()}
        />
      </Stack>

      <ProductFormDialog
        open={isFormOpen}
        editingProduct={editingProduct}
        units={units}
        onOpenChange={handleFormOpenChange}
      />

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
