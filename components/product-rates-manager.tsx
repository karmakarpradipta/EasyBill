"use client";

import { memo, useCallback, useState } from "react";
import {
  Badge,
  Button,
  Field,
  HStack,
  NumberInput,
  Stack,
  Table,
  Text,
} from "@chakra-ui/react";
import { SearchX } from "lucide-react";
import { updateProductRate } from "@/server/products";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import type { ProductRateRow } from "@/lib/master-lists-query";
import { formatInr, formatQuantity, parseDecimalInput } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import {
  InfiniteScrollFooter,
  useInfiniteList,
} from "@/components/ui/infinite-scroll";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { TableEmptyRow } from "@/components/ui/table-empty-row";
import { toaster } from "@/components/ui/toaster";

const RATE_PARSE_OPTIONS = {
  scale: 2,
  maxIntegerDigits: 12,
  allowZero: true,
} as const;

const ProductRateTableRow = memo(function ProductRateTableRow({
  item,
  onSaved,
}: {
  item: ProductRateRow;
  onSaved: (
    id: string,
    defaultRate: string,
    updatedPacks: Array<{ id: string; rate: string }>,
  ) => void;
}) {
  const { language, t } = useLanguage();
  const [draft, setDraft] = useState(item.defaultRate);
  const [prevSavedRate, setPrevSavedRate] = useState(item.defaultRate);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (prevSavedRate !== item.defaultRate) {
    setPrevSavedRate(item.defaultRate);
    setDraft(item.defaultRate);
    setError(null);
  }

  const productName = getLocalizedName(item.name, item.nameBn, language);
  const localizedUnitName = getLocalizedName(
    item.baseUnitName,
    item.baseUnitNameBn,
    language,
  );
  const unitDisplay = item.baseUnitSymbol
    ? `${localizedUnitName} (${item.baseUnitSymbol})`
    : localizedUnitName;

  const parsedDraft = parseDecimalInput(draft, RATE_PARSE_OPTIONS);
  const isDirty = parsedDraft !== null && parsedDraft !== item.defaultRate;

  async function handleSave() {
    if (isSaving || !isDirty) return;

    const normalized = parseDecimalInput(draft, RATE_PARSE_OPTIONS);
    if (!normalized) {
      setError(t.validation.rateInvalid);
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const result = await updateProductRate({
        id: item.id,
        defaultRate: normalized,
      });

      if (!result.success) {
        setError(result.message);
        toaster.create({
          title: t.rates.updateFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      setDraft(result.defaultRate);
      setPrevSavedRate(result.defaultRate);
      onSaved(item.id, result.defaultRate, result.updatedPacks);

      const description =
        result.updatedPackCount > 0
          ? formatMessage(t.rates.updatedWithPacksDescription, {
              name: productName,
              rate: formatInr(result.defaultRate),
              count: result.updatedPackCount,
            })
          : formatMessage(t.rates.updatedDescription, {
              name: productName,
              rate: formatInr(result.defaultRate),
            });

      toaster.create({
        title: t.rates.updatedToast,
        description,
        type: "success",
      });
    } catch {
      const message = t.common.errorDescription;
      setError(message);
      toaster.create({
        title: t.rates.updateFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Table.Row>
      <Table.Cell>
        <Text fontWeight="medium" textStyle="lg">
          {productName}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text textStyle="lg" color="fg.muted">
          {unitDisplay}
        </Text>
      </Table.Cell>
      <Table.Cell>
        {item.packUnits.length === 0 ? (
          <Text textStyle="md" color="fg.muted">
            —
          </Text>
        ) : (
          <Stack gap="1.5" align="flex-start">
            {item.packUnits.map((pack) => {
              const packName = getLocalizedName(
                pack.name,
                pack.nameBn,
                language,
              );
              const baseLabel = item.baseUnitSymbol || localizedUnitName;
              return (
                <Badge
                  key={pack.id}
                  variant="subtle"
                  size="md"
                  fontWeight="normal"
                  px="2.5"
                  py="1"
                  gap="1.5"
                >
                  <Text as="span" fontWeight="medium">
                    {packName}
                  </Text>
                  <Text as="span" color="fg.muted">
                    ({formatQuantity(pack.quantityInBase)} {baseLabel}):
                  </Text>
                  <Text as="span" fontWeight="semibold">
                    {formatInr(pack.rate)}
                  </Text>
                </Badge>
              );
            })}
          </Stack>
        )}
      </Table.Cell>
      <Table.Cell minW={{ base: "60", md: "96" }}>
        <Field.Root invalid={!!error}>
          <HStack gap="2" align="center">
            <NumberInput.Root
              size="lg"
              w={{ base: "full", md: "64", lg: "72" }}
              value={draft}
              min={0}
              step={1}
              inputMode="decimal"
              disabled={isSaving}
              invalid={!!error}
              onValueChange={(details) => {
                setDraft(details.value);
                if (error) setError(null);
              }}
            >
              <NumberInput.Control />
              <NumberInput.Input
                bg="bg"
                placeholder={t.products.defaultRatePlaceholder}
                aria-label={formatMessage(t.rates.rateInputAria, {
                  name: productName,
                })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void handleSave();
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setDraft(item.defaultRate);
                    setError(null);
                  }
                }}
              />
            </NumberInput.Root>
            <Button
              type="button"
              size="lg"
              disabled={!isDirty}
              loading={isSaving}
              onClick={() => void handleSave()}
            >
              {t.rates.updateButton}
            </Button>
          </HStack>
          <Field.ErrorText textStyle="xs">{error}</Field.ErrorText>
        </Field.Root>
      </Table.Cell>
    </Table.Row>
  );
});

export function ProductRatesManager({
  initialProducts,
  initialNextCursor,
  initialHasMore,
  query,
}: {
  initialProducts: ProductRateRow[];
  initialNextCursor: string | null;
  initialHasMore: boolean;
  query: string;
}) {
  const { t } = useLanguage();

  const {
    items: loadedProducts,
    setItems,
    hasMore,
    isLoadingMore,
    sentinelRef,
    loadMore,
  } = useInfiniteList<ProductRateRow>({
    initialItems: initialProducts,
    initialNextCursor,
    initialHasMore,
    filterKey: query,
    apiPath: "/api/products/rates",
    queryParams: {
      q: query,
    },
  });

  const handleRowSaved = useCallback(
    (
      id: string,
      defaultRate: string,
      updatedPacks: Array<{ id: string; rate: string }>,
    ) => {
      const rateByPackId = new Map(
        updatedPacks.map((pack) => [pack.id, pack.rate]),
      );
      setItems((prev) =>
        prev.map((row) =>
          row.id === id
            ? {
                ...row,
                defaultRate,
                packUnits:
                  rateByPackId.size > 0
                    ? row.packUnits.map((pack) =>
                        rateByPackId.has(pack.id)
                          ? { ...pack, rate: rateByPackId.get(pack.id)! }
                          : pack,
                      )
                    : row.packUnits,
              }
            : row,
        ),
      );
    },
    [setItems],
  );

  const hasFilters = query.length > 0;

  return (
    <Stack gap="6">
      <ListToolbar
        initialQuery={query}
        searchPlaceholder={t.rates.searchPlaceholder}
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
                <Table.ColumnHeader>{t.products.colProduct}</Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.colBaseUnit}
                </Table.ColumnHeader>
                <Table.ColumnHeader>{t.rates.colPackRates}</Table.ColumnHeader>
                <Table.ColumnHeader>
                  {t.products.colDefaultRate}
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loadedProducts.length === 0 ? (
                <TableEmptyRow
                  colSpan={4}
                  icon={hasFilters ? <SearchX /> : undefined}
                  message={
                    hasFilters ? t.rates.emptyFiltered : t.rates.emptyDefault
                  }
                />
              ) : (
                loadedProducts.map((item) => (
                  <ProductRateTableRow
                    key={item.id}
                    item={item}
                    onSaved={handleRowSaved}
                  />
                ))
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
    </Stack>
  );
}
