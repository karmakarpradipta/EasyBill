"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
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
  RadioGroup,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { SquarePen, X } from "lucide-react";
import { updateBusinessProfile } from "@/server/business-profile";
import {
  resolveBusinessProfileText,
  type BusinessProfileData,
} from "@/lib/business-profile-shared";
import { formatMessage, LANGUAGE_OPTIONS } from "@/lib/i18n";
import { MAX_EMAIL_LENGTH } from "@/lib/validation";
import { useLanguage } from "@/components/language-provider";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

interface BusinessProfileValues {
  businessName: string;
  businessNameBn: string;
  phone: string;
  email: string;
  address: string;
  addressBn: string;
  billPrefix: string;
  billLanguage: "en" | "bn";
}

function toFormValues(profile: BusinessProfileData): BusinessProfileValues {
  return {
    businessName: profile.businessName ?? "",
    businessNameBn: profile.businessNameBn ?? "",
    phone: profile.phone ?? "",
    email: profile.email ?? "",
    address: profile.address ?? "",
    addressBn: profile.addressBn ?? "",
    billPrefix: profile.billPrefix,
    billLanguage: profile.billLanguage,
  };
}

function getCurrentFyShortPair(): string {
  const nowIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const calendarYear = Number(nowIst.slice(0, 4));
  const month = Number(nowIst.slice(5, 7));
  const fyStart = month >= 4 ? calendarYear : calendarYear - 1;
  return `${String(fyStart).slice(-2)}${String(fyStart + 1).slice(-2)}`;
}

function BusinessProfileDialogBody({
  initialProfile,
  onClose,
  onSuccessClose,
  onBusyChange,
}: {
  initialProfile: BusinessProfileData;
  onClose: () => void;
  onSuccessClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [formError, setFormError] = useState<string | null>(null);
  const [fyShortPair] = useState<string>(() => getCurrentFyShortPair());

  const schema = useMemo(
    () =>
      z.object({
        businessName: z.string().trim().max(150),
        businessNameBn: z.string().trim().max(150),
        phone: z.string().trim().max(40),
        email: z
          .string()
          .trim()
          .max(MAX_EMAIL_LENGTH, t.validation.invalidEmail)
          .refine(
            (val) =>
              val.length === 0 || z.string().email().safeParse(val).success,
            t.validation.invalidEmail,
          ),
        address: z.string().trim().max(500),
        addressBn: z.string().trim().max(500),
        billPrefix: z
          .string()
          .trim()
          .toUpperCase()
          .min(1, t.validation.billPrefixRequired)
          .max(4, t.validation.billPrefixMax)
          .regex(/^[A-Za-z0-9]+$/, t.validation.billPrefixNoSpaces),
        billLanguage: z.enum(["en", "bn"]),
      }),
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<BusinessProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(initialProfile),
  });

  const watchedPrefix = useWatch({ control, name: "billPrefix" });
  const previewPrefix =
    watchedPrefix.trim().replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) ||
    "INV";
  const exampleBillNumber = `${previewPrefix}-${fyShortPair}-00001`;

  useEffect(() => {
    onBusyChange(isSubmitting);
    return () => onBusyChange(false);
  }, [isSubmitting, onBusyChange]);

  async function onSubmit(values: BusinessProfileValues) {
    setFormError(null);
    try {
      const result = await updateBusinessProfile(values);

      if (!result.success) {
        setFormError(result.message);
        toaster.create({
          title: t.businessProfile.updateFailedTitle,
          description: result.message,
          type: "error",
        });
        return;
      }

      reset(toFormValues(result.profile));
      toaster.create({
        title: t.businessProfile.updatedTitle,
        type: "success",
      });
      onSuccessClose();
      router.refresh();
    } catch {
      const message = t.common.errorDescription;
      setFormError(message);
      toaster.create({
        title: t.businessProfile.updateFailedTitle,
        description: message,
        type: "error",
      });
    }
  }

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
          {t.businessProfile.modalTitle}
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
            <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
              <Field.Root invalid={!!errors.businessName}>
                <Field.Label textStyle="md">
                  {t.businessProfile.businessNameLabel}
                </Field.Label>
                <Input
                  size="lg"
                  type="text"
                  placeholder={t.businessProfile.businessNamePlaceholder}
                  {...register("businessName")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.businessName?.message}
                </Field.ErrorText>
              </Field.Root>

              <Field.Root invalid={!!errors.businessNameBn}>
                <Field.Label textStyle="md">
                  {t.businessProfile.businessNameBnLabel}
                </Field.Label>
                <Input
                  size="lg"
                  type="text"
                  placeholder={t.businessProfile.businessNameBnPlaceholder}
                  {...register("businessNameBn")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.businessNameBn?.message}
                </Field.ErrorText>
              </Field.Root>
            </SimpleGrid>

            <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
              <Field.Root invalid={!!errors.phone}>
                <Field.Label textStyle="md">
                  {t.businessProfile.phoneLabel}
                </Field.Label>
                <Input
                  size="lg"
                  type="tel"
                  placeholder={t.businessProfile.phonePlaceholder}
                  {...register("phone")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.phone?.message}
                </Field.ErrorText>
              </Field.Root>

              <Field.Root invalid={!!errors.email}>
                <Field.Label textStyle="md">
                  {t.businessProfile.emailLabel}
                </Field.Label>
                <Input
                  size="lg"
                  type="email"
                  placeholder={t.businessProfile.emailPlaceholder}
                  {...register("email")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.email?.message}
                </Field.ErrorText>
              </Field.Root>
            </SimpleGrid>

            <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
              <Field.Root invalid={!!errors.address}>
                <Field.Label textStyle="md">
                  {t.businessProfile.addressLabel}
                </Field.Label>
                <Textarea
                  size="lg"
                  rows={2}
                  placeholder={t.businessProfile.addressPlaceholder}
                  {...register("address")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.address?.message}
                </Field.ErrorText>
              </Field.Root>

              <Field.Root invalid={!!errors.addressBn}>
                <Field.Label textStyle="md">
                  {t.businessProfile.addressBnLabel}
                </Field.Label>
                <Textarea
                  size="lg"
                  rows={2}
                  placeholder={t.businessProfile.addressBnPlaceholder}
                  {...register("addressBn")}
                />
                <Field.ErrorText textStyle="sm">
                  {errors.addressBn?.message}
                </Field.ErrorText>
              </Field.Root>
            </SimpleGrid>

            <SimpleGrid columns={{ base: 1, md: 2 }} gap="4" alignItems="start">
              <Field.Root required invalid={!!errors.billPrefix}>
                <Field.Label textStyle="md">
                  {t.businessProfile.billPrefixLabel}
                  <Field.RequiredIndicator />
                </Field.Label>
                <Input
                  size="lg"
                  type="text"
                  maxLength={4}
                  placeholder={t.businessProfile.billPrefixPlaceholder}
                  {...register("billPrefix")}
                />
                <Field.HelperText textStyle="xs">
                  {formatMessage(t.businessProfile.billPrefixHelper, {
                    example: exampleBillNumber,
                  })}
                </Field.HelperText>
                <Field.ErrorText textStyle="sm">
                  {errors.billPrefix?.message}
                </Field.ErrorText>
              </Field.Root>

              <Field.Root>
                <Field.Label textStyle="md">
                  {t.businessProfile.billLanguageLabel}
                </Field.Label>
                <Controller
                  control={control}
                  name="billLanguage"
                  render={({ field }) => (
                    <RadioGroup.Root
                      size="lg"
                      value={field.value}
                      onValueChange={(details) => {
                        if (details.value === "en" || details.value === "bn") {
                          field.onChange(details.value);
                        }
                      }}
                    >
                      <HStack gap="6" wrap="wrap" pt="2">
                        {LANGUAGE_OPTIONS.map(({ value, label }) => (
                          <RadioGroup.Item
                            key={value}
                            value={value}
                            cursor="pointer"
                          >
                            <RadioGroup.ItemHiddenInput />
                            <RadioGroup.ItemIndicator />
                            <RadioGroup.ItemText>{label}</RadioGroup.ItemText>
                          </RadioGroup.Item>
                        ))}
                      </HStack>
                    </RadioGroup.Root>
                  )}
                />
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
            onClick={onClose}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            size="lg"
            loading={isSubmitting}
            disabled={!isDirty}
          >
            {t.businessProfile.saveChanges}
          </Button>
        </Dialog.Footer>
      </chakra.form>
    </>
  );
}

/**
 * Displays a compact summary of the active Business Profile on `/dashboard/settings`
 * and opens a scrollable modal dialog to edit contact details, prefix, and bill language.
 */
export function BusinessProfileForm({
  initialProfile,
}: {
  initialProfile: BusinessProfileData;
}) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const billLanguageLabel =
    LANGUAGE_OPTIONS.find((opt) => opt.value === initialProfile.billLanguage)
      ?.label ?? initialProfile.billLanguage;
  const displayedBusinessName = resolveBusinessProfileText(
    initialProfile.businessName,
    initialProfile.businessNameBn,
    initialProfile.billLanguage,
  );
  const displayedAddress = resolveBusinessProfileText(
    initialProfile.address,
    initialProfile.addressBn,
    initialProfile.billLanguage,
  );

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen && isBusy) return;
    setIsOpen(nextOpen);
  }

  return (
    <>
      <Stack gap="4" align="flex-start">
        <Stack gap="2">
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.businessNameSummaryLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {displayedBusinessName || t.businessProfile.notSet}
            </Text>
          </Text>
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.phoneLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {initialProfile.phone || t.businessProfile.notSet}
            </Text>
          </Text>
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.emailLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {initialProfile.email || t.businessProfile.notSet}
            </Text>
          </Text>
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.addressSummaryLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {displayedAddress || t.businessProfile.notSet}
            </Text>
          </Text>
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.billPrefixLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {initialProfile.billPrefix}
            </Text>
          </Text>
          <Text textStyle="md">
            <Text as="span" color="fg.muted">
              {t.businessProfile.billLanguageLabel}:{" "}
            </Text>
            <Text as="span" fontWeight="medium">
              {billLanguageLabel}
            </Text>
          </Text>
        </Stack>

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => setIsOpen(true)}
        >
          <SquarePen size={16} />
          {t.businessProfile.editButton}
        </Button>
      </Stack>

      <Dialog.Root
        open={isOpen}
        size="xl"
        placement="center"
        scrollBehavior="inside"
        closeOnInteractOutside={!isBusy}
        closeOnEscape={!isBusy}
        onOpenChange={(details) => handleDialogOpenChange(details.open)}
      >
        <Portal>
          <Dialog.Backdrop />
          <Dialog.Positioner>
            <Dialog.Content
              bg="bg.panel"
              borderWidth="1px"
              borderColor="border"
              maxH="calc(100vh - 4rem)"
              display="flex"
              flexDirection="column"
            >
              {isOpen && (
                <BusinessProfileDialogBody
                  initialProfile={initialProfile}
                  onClose={() => handleDialogOpenChange(false)}
                  onSuccessClose={() => setIsOpen(false)}
                  onBusyChange={setIsBusy}
                />
              )}
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  );
}
