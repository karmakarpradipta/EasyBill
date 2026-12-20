"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import {
  Badge,
  Box,
  Button,
  Card,
  Field,
  Flex,
  Heading,
  HStack,
  NumberInput,
  Stack,
  Text,
} from "@chakra-ui/react";
import { ArrowRight } from "lucide-react";
import { updateProductRate } from "@/server/products";
import {
  formatMessage,
  getAlternateNameKeyword,
  getLocalizedName,
} from "@/lib/i18n";
import type { ProductRateRow } from "@/lib/master-lists-query";
import { formatInr, formatQuantity, parseDecimalInput } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import {
  SearchableCombobox,
  type SearchableComboboxItem,
} from "@/components/ui/searchable-combobox";
import { toaster } from "@/components/ui/toaster";

const RATE_PARSE_OPTIONS = {
  scale: 2,
  maxIntegerDigits: 12,
  allowZero: true,
} as const;

/**
 * Single-product rate updater card for the dashboard overview. Lets the user
 * pick one product via combobox, inspect its active pack rates, and update its
 * default rate (atomically recalculating pack rates via Model 3).
 */
export function QuickRateUpdateCard({
  products: initialProducts,
}: {
  products: ProductRateRow[];
}) {
  const { language, t } = useLanguage();
  const [products, setProducts] = useState<ProductRateRow[]>(initialProducts);
  const [prevInitialProducts, setPrevInitialProducts] =
    useState<ProductRateRow[]>(initialProducts);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [draft, setDraft] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (prevInitialProducts !== initialProducts) {
    setPrevInitialProducts(initialProducts);
    setProducts(initialProducts);
    const updatedSelected = initialProducts.find(
      (p) => p.id === selectedProductId,
    );
    if (selectedProductId && !updatedSelected) {
      setSelectedProductId("");
      setDraft("");
      setError(null);
    } else if (updatedSelected) {
      setDraft(updatedSelected.defaultRate);
      setError(null);
    }
  }

  const productItems = useMemo<SearchableComboboxItem[]>(
    () =>
      products.map((product) => {
        const displayName = getLocalizedName(
          product.name,
          product.nameBn,
          language,
        );
        const unitLabel =
          product.baseUnitSymbol ||
          getLocalizedName(
            product.baseUnitName,
            product.baseUnitNameBn,
            language,
          );
        const altName = getAlternateNameKeyword(
          product.name,
          product.nameBn,
          language,
        );
        const altUnit = getAlternateNameKeyword(
          product.baseUnitName,
          product.baseUnitNameBn,
          language,
        );
        const keywords =
          [altName, altUnit, product.baseUnitSymbol].filter(Boolean).join(" ") ||
          null;

        return {
          value: product.id,
          label: `${displayName} (${unitLabel})`,
          keywords,
        };
      }),
    [language, products],
  );

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const selectedBaseUnitLabel = selectedProduct
    ? selectedProduct.baseUnitSymbol ||
      getLocalizedName(
        selectedProduct.baseUnitName,
        selectedProduct.baseUnitNameBn,
        language,
      )
    : "";

  const parsedDraft = parseDecimalInput(draft, RATE_PARSE_OPTIONS);
  const isDirty =
    selectedProduct !== null &&
    (parsedDraft === null || parsedDraft !== selectedProduct.defaultRate);

  function handleSelectProduct(nextId: string) {
    setSelectedProductId(nextId);
    setError(null);
    const nextProduct = products.find((p) => p.id === nextId);
    setDraft(nextProduct ? nextProduct.defaultRate : "");
  }

  async function handleSave() {
    if (!selectedProduct || isSaving || !isDirty) return;

    const normalized = parseDecimalInput(draft, RATE_PARSE_OPTIONS);
    if (!normalized) {
      setError(t.validation.rateInvalid);
      return;
    }

    setError(null);
    setIsSaving(true);
    const result = await updateProductRate({
      id: selectedProduct.id,
      defaultRate: normalized,
    });
    setIsSaving(false);

    if (!result.success) {
      setError(result.message);
      toaster.create({
        title: t.rates.updateFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    const rateByPackId = new Map(
      result.updatedPacks.map((pack) => [pack.id, pack.rate]),
    );
    setProducts((prev) =>
      prev.map((row) =>
        row.id === selectedProduct.id
          ? {
              ...row,
              defaultRate: result.defaultRate,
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
    setDraft(result.defaultRate);

    const productName = getLocalizedName(
      selectedProduct.name,
      selectedProduct.nameBn,
      language,
    );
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
  }

  if (products.length === 0) {
    return null;
  }

  return (
    <Stack gap="4">
      <HStack justify="space-between" align="center">
        <Heading as="h2" size="lg">
          {t.rates.quickTitle}
        </Heading>
        <Button asChild variant="ghost" size="sm">
          <NextLink href="/dashboard/rates">
            {t.rates.viewAllRates}
            <ArrowRight size={16} />
          </NextLink>
        </Button>
      </HStack>

      <Card.Root variant="outline" bg="bg.panel">
        <Card.Body>
          <Stack gap="4">
            <Flex
              gap="3"
              direction={{ base: "column", md: "row" }}
              align={{ base: "stretch", md: "flex-start" }}
            >
              <Box flex="1" minW="0">
                <SearchableCombobox
                  items={productItems}
                  value={selectedProductId}
                  onValueChange={handleSelectProduct}
                  placeholder={t.rates.selectProductPlaceholder}
                  emptyLabel={t.rates.noProductsFound}
                  disabled={isSaving}
                  ariaLabel={t.rates.selectProductPlaceholder}
                />
              </Box>

              <Field.Root
                invalid={!!error}
                w={{ base: "full", md: "auto" }}
                flexShrink={0}
              >
                <HStack gap="2" align="center">
                  <NumberInput.Root
                    size="lg"
                    w={{ base: "full", md: "64", lg: "72" }}
                    value={draft}
                    min={0}
                    step={1}
                    inputMode="decimal"
                    disabled={!selectedProduct || isSaving}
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
                      aria-label={
                        selectedProduct
                          ? formatMessage(t.rates.rateInputAria, {
                              name: getLocalizedName(
                                selectedProduct.name,
                                selectedProduct.nameBn,
                                language,
                              ),
                            })
                          : t.rates.defaultRateLabel
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleSave();
                        } else if (event.key === "Escape" && selectedProduct) {
                          event.preventDefault();
                          setDraft(selectedProduct.defaultRate);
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
            </Flex>

            {selectedProduct && (
              <HStack gap="2" wrap="wrap" align="center">
                <Text textStyle="sm" color="fg.muted" fontWeight="medium">
                  {t.rates.colPackRates}:
                </Text>
                {selectedProduct.packUnits.length === 0 ? (
                  <Text textStyle="sm" color="fg.muted">
                    {t.rates.noPackUnits}
                  </Text>
                ) : (
                  selectedProduct.packUnits.map((pack) => {
                    const packName = getLocalizedName(
                      pack.name,
                      pack.nameBn,
                      language,
                    );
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
                          ({formatQuantity(pack.quantityInBase)}{" "}
                          {selectedBaseUnitLabel}):
                        </Text>
                        <Text as="span" fontWeight="semibold">
                          {formatInr(pack.rate)}
                        </Text>
                      </Badge>
                    );
                  })
                )}
              </HStack>
            )}
          </Stack>
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}
