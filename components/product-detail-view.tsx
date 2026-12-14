"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Heading,
  HStack,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { SquarePen, Trash2 } from "lucide-react";
import { deleteProduct } from "@/server/products";
import { formatMessage, getLocalizedName } from "@/lib/i18n";
import type { ProductDetail, UnitOption } from "@/lib/master-lists-query";
import { formatInr } from "@/lib/money";
import { useLanguage } from "@/components/language-provider";
import { ProductFormDialog } from "@/components/product-form-dialog";
import { ProductPackUnitsPanel } from "@/components/product-pack-units-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader, PageShell } from "@/components/ui/page-header";
import { toaster } from "@/components/ui/toaster";

function DetailItem({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap="1">
      <Text textStyle="xs" color="fg.muted" fontWeight="medium">
        {label}
      </Text>
      {children}
    </Stack>
  );
}

/**
 * Full-page view of a single product's bilingual details, base unit settings,
 * bill usage summary, and inline pack unit management.
 */
export function ProductDetailView({
  product,
  units,
}: {
  product: ProductDetail;
  units: UnitOption[];
}) {
  const router = useRouter();
  const { language, t } = useLanguage();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const displayName = getLocalizedName(product.name, product.nameBn, language);
  const localizedUnitName = getLocalizedName(
    product.baseUnitName,
    product.baseUnitNameBn,
    language,
  );
  const unitDisplay = product.baseUnitSymbol
    ? `${localizedUnitName} (${product.baseUnitSymbol})`
    : localizedUnitName;
  const unitShort = product.baseUnitSymbol || localizedUnitName;
  const packCount = product.packUnits.length;
  const packBadgeLabel =
    packCount === 1
      ? t.products.packCountSingle
      : formatMessage(t.products.packCountLabel, { count: packCount });

  async function handleConfirmDelete() {
    setIsDeleting(true);
    const result = await deleteProduct(product.id);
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
    setIsDeleteOpen(false);
    router.push("/dashboard/products");
    router.refresh();
  }

  return (
    <PageShell
      header={
        <PageHeader
          backHref="/dashboard/products"
          backLabel={t.common.back}
          title={displayName}
          subtitle={t.products.detailSubtitle}
          actions={
            <HStack gap="2" flexWrap="wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsEditOpen(true)}
              >
                <SquarePen size={16} />
                {t.common.edit}
              </Button>
              <Button
                type="button"
                variant="outline"
                colorPalette="red"
                size="sm"
                onClick={() => setIsDeleteOpen(true)}
              >
                <Trash2 size={16} />
                {t.common.delete}
              </Button>
            </HStack>
          }
        />
      }
    >
      <Stack gap="6">
        <Card.Root variant="outline" bg="bg.panel">
          <Card.Header pb="3" borderBottomWidth="1px">
            <Heading as="h2" size="md">
              {t.products.detailsSectionTitle}
            </Heading>
          </Card.Header>
          <Card.Body pt="5">
            <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap="6">
              <DetailItem label={t.products.englishNameLabel}>
                <Text textStyle="md" fontWeight="medium">
                  {product.name}
                </Text>
              </DetailItem>

              <DetailItem label={t.products.bengaliNameLabel}>
                <Text textStyle="md" fontWeight="medium">
                  {product.nameBn || t.products.notProvided}
                </Text>
              </DetailItem>

              <DetailItem label={t.products.colBaseUnit}>
                <Text textStyle="md" fontWeight="medium">
                  {unitDisplay}
                </Text>
              </DetailItem>

              <DetailItem label={t.products.defaultRateLabel}>
                <Text textStyle="md" fontWeight="semibold">
                  {formatInr(product.defaultRate)}{" "}
                  <Text as="span" textStyle="sm" color="fg.muted" fontWeight="normal">
                    / {unitShort}
                  </Text>
                </Text>
              </DetailItem>

              <DetailItem label={t.products.decimalRuleLabel}>
                <HStack>
                  <Badge
                    variant="subtle"
                    colorPalette={product.baseUnitAllowDecimal ? "blue" : "gray"}
                  >
                    {product.baseUnitAllowDecimal
                      ? t.units.decimalAllowed
                      : t.units.decimalWholeOnly}
                  </Badge>
                </HStack>
              </DetailItem>

              <DetailItem label={t.products.usageCountLabel}>
                <Text textStyle="sm" color={product.billCount > 0 ? "fg" : "fg.muted"}>
                  {product.billCount > 0
                    ? formatMessage(t.products.usedInBillsCount, {
                        count: product.billCount,
                      })
                    : t.products.notUsedInBills}
                </Text>
              </DetailItem>

              <DetailItem label={t.products.createdLabel}>
                <Text textStyle="sm" color="fg.muted">
                  {product.createdLabel}
                </Text>
              </DetailItem>

              <DetailItem label={t.products.updatedLabel}>
                <Text textStyle="sm" color="fg.muted">
                  {product.updatedLabel}
                </Text>
              </DetailItem>
            </SimpleGrid>
          </Card.Body>
        </Card.Root>

        <Card.Root variant="outline" bg="bg.panel">
          <Card.Header pb="3" borderBottomWidth="1px">
            <HStack justify="space-between" align="center" gap="3">
              <Heading as="h2" size="md">
                {t.products.packsSectionTitle}
              </Heading>
              <Badge variant="subtle" size="md">
                {packBadgeLabel}
              </Badge>
            </HStack>
          </Card.Header>
          <Card.Body pt="5">
            <ProductPackUnitsPanel product={product} detailed />
          </Card.Body>
        </Card.Root>
      </Stack>

      <ProductFormDialog
        open={isEditOpen}
        editingProduct={product}
        units={units}
        onOpenChange={setIsEditOpen}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title={t.products.deleteModalTitle}
        description={formatMessage(t.products.deleteConfirmText, {
          name: displayName,
        })}
        cancelLabel={t.common.cancel}
        confirmLabel={t.common.delete}
        loading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </PageShell>
  );
}
