"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  chakra,
  Dialog,
  Field,
  IconButton,
  Input,
  NumberInput,
  Portal,
  Stack,
} from "@chakra-ui/react";
import { X } from "lucide-react";
import { createProduct, updateProduct } from "@/server/products";
import { getAlternateNameKeyword, getLocalizedName } from "@/lib/i18n";
import { parseDecimalInput } from "@/lib/money";
import type { ProductRow, UnitOption } from "@/lib/master-lists-query";
import { useLanguage } from "@/components/language-provider";
import {
  SearchableCombobox,
  type SearchableComboboxItem,
} from "@/components/ui/searchable-combobox";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

interface ProductFormValues {
  name: string;
  nameBn: string;
  baseUnitId: string;
  defaultRate: string;
}

type EditableProduct = Pick<
  ProductRow,
  "id" | "name" | "nameBn" | "baseUnitId" | "defaultRate"
>;

function ProductFormBody({
  editingProduct,
  units,
  dialogContentRef,
  onClose,
  onSuccessClose,
  onSubmittingChange,
}: {
  editingProduct: EditableProduct | null;
  units: UnitOption[];
  dialogContentRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onSuccessClose: () => void;
  onSubmittingChange: (submitting: boolean) => void;
}) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [formError, setFormError] = useState<string | null>(null);

  const selectableUnitItems = useMemo<SearchableComboboxItem[]>(
    () =>
      units.map((unit) => {
        const displayName = getLocalizedName(unit.name, unit.nameBn, language);
        const altName = getAlternateNameKeyword(
          unit.name,
          unit.nameBn,
          language,
        );
        const keywords =
          [altName, unit.symbol].filter(Boolean).join(" ") || null;
        return {
          value: unit.id,
          label: unit.symbol ? `${displayName} (${unit.symbol})` : displayName,
          keywords,
        };
      }),
    [language, units],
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
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: editingProduct?.name ?? "",
      nameBn: editingProduct?.nameBn ?? "",
      baseUnitId: editingProduct?.baseUnitId ?? units[0]?.id ?? "",
      defaultRate: editingProduct?.defaultRate ?? "0.00",
    },
  });

  async function onSubmit(values: ProductFormValues) {
    setFormError(null);
    onSubmittingChange(true);
    try {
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
      onSuccessClose();
      router.refresh();
    } catch {
      const message = t.common.errorDescription;
      setFormError(message);
      toaster.create({
        title: t.products.saveFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      onSubmittingChange(false);
    }
  }

  const hasNoSelectableUnits = units.length === 0;

  return (
    <>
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
        <Tooltip content={t.common.close}>
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t.common.close}
            disabled={isSubmitting}
            onClick={onClose}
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
            {hasNoSelectableUnits && (
              <Alert.Root status="warning" size="md">
                <Alert.Indicator />
                <Alert.Title textStyle="sm">
                  {t.products.noActiveUnitsWarning}
                </Alert.Title>
              </Alert.Root>
            )}

            <Field.Root required invalid={!!errors.name}>
              <Field.Label textStyle="md">
                {t.products.nameLabel}
                <Field.RequiredIndicator />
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
              <Field.Label textStyle="md">{t.common.nameBnLabel}</Field.Label>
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

            <Field.Root required invalid={!!errors.baseUnitId}>
              <Field.Label textStyle="md">
                {t.products.baseUnitLabel}
                <Field.RequiredIndicator />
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

            <Field.Root required invalid={!!errors.defaultRate}>
              <Field.Label textStyle="md">
                {t.products.defaultRateLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <Controller
                name="defaultRate"
                control={control}
                render={({ field }) => (
                  <NumberInput.Root
                    size="lg"
                    w="full"
                    value={field.value ?? ""}
                    min={0}
                    step={1}
                    inputMode="decimal"
                    disabled={isSubmitting}
                    invalid={!!errors.defaultRate}
                    onValueChange={(details) => field.onChange(details.value)}
                    onFocusChange={(details) => {
                      if (!details.focused) {
                        field.onBlur();
                      }
                    }}
                  >
                    <NumberInput.Control />
                    <NumberInput.Input
                      placeholder={t.products.defaultRatePlaceholder}
                    />
                  </NumberInput.Root>
                )}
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
          flexShrink={0}
        >
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isSubmitting}
            onClick={onClose}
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
      </chakra.form>
    </>
  );
}

/**
 * Reusable modal form for creating a product or editing an existing product's
 * English/Bengali names, base unit, and default rate.
 */
export function ProductFormDialog({
  open,
  editingProduct,
  units,
  onOpenChange,
}: {
  open: boolean;
  editingProduct: EditableProduct | null;
  units: UnitOption[];
  onOpenChange: (open: boolean) => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dialogContentRef = useRef<HTMLDivElement | null>(null);

  function handleDialogOpenChange(nextOpen: boolean) {
    if (isSubmitting) return;
    onOpenChange(nextOpen);
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => handleDialogOpenChange(details.open)}
      placement="center"
      scrollBehavior="inside"
      size="md"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="4">
          <Dialog.Content ref={dialogContentRef} rounded="xl">
            {open && (
              <ProductFormBody
                key={editingProduct?.id ?? "new"}
                editingProduct={editingProduct}
                units={units}
                dialogContentRef={dialogContentRef}
                onClose={() => handleDialogOpenChange(false)}
                onSuccessClose={() => onOpenChange(false)}
                onSubmittingChange={setIsSubmitting}
              />
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
