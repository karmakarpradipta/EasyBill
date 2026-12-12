"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Box,
  Button,
  Center,
  Field,
  HStack,
  Image,
  Input,
  RadioGroup,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { Building2, Trash2, Upload } from "lucide-react";
import { updateBusinessProfile } from "@/server/business-profile";
import type { BusinessProfileData } from "@/lib/business-profile";
import { formatMessage, LANGUAGE_OPTIONS } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";
import { toaster } from "@/components/ui/toaster";

const MAX_LOGO_DIMENSION = 256;
const MAX_LOGO_DATA_LENGTH = 280_000;
const ACCEPTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

interface BusinessProfileValues {
  businessName: string;
  phone: string;
  email: string;
  address: string;
  billPrefix: string;
  billLanguage: "en" | "bn";
  logoData: string | null;
}

function toFormValues(profile: BusinessProfileData): BusinessProfileValues {
  return {
    businessName: profile.businessName ?? "",
    phone: profile.phone ?? "",
    email: profile.email ?? "",
    address: profile.address ?? "",
    billPrefix: profile.billPrefix,
    billLanguage: profile.billLanguage,
    logoData: profile.logoData ?? null,
  };
}

/**
 * Resizes the selected logo image in the browser so it fits comfortably inside
 * the DB column and renders instantly in printed bills without network fetches.
 */
async function resizeLogoToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new window.Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error("Image load failed"));
      imageEl.src = objectUrl;
    });

    const scale = Math.min(
      1,
      MAX_LOGO_DIMENSION / img.naturalWidth,
      MAX_LOGO_DIMENSION / img.naturalHeight,
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context unavailable");
    }

    ctx.drawImage(img, 0, 0, width, height);

    const outputMime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    let dataUrl = canvas.toDataURL(outputMime, 0.85);
    if (dataUrl.length > MAX_LOGO_DATA_LENGTH) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    }
    if (dataUrl.length > MAX_LOGO_DATA_LENGTH) {
      throw new Error("Logo image is too large");
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function BusinessProfileForm({
  initialProfile,
}: {
  initialProfile: BusinessProfileData;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        businessName: z.string().trim().max(150),
        phone: z.string().trim().max(40),
        email: z
          .string()
          .trim()
          .refine(
            (val) =>
              val.length === 0 || z.string().email().safeParse(val).success,
            t.validation.invalidEmail,
          ),
        address: z.string().trim().max(500),
        billPrefix: z
          .string()
          .trim()
          .min(1, t.validation.billPrefixRequired)
          .max(12, t.validation.billPrefixMax)
          .regex(/^\S+$/, t.validation.billPrefixNoSpaces),
        billLanguage: z.enum(["en", "bn"]),
        logoData: z.string().nullable(),
      }),
    [t.validation],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<BusinessProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(initialProfile),
  });

  const watchedLogoData = useWatch({ control, name: "logoData" });
  const watchedPrefix = useWatch({ control, name: "billPrefix" });
  const previewPrefix = watchedPrefix.trim() || "INV";
  const exampleBillNumber = `${previewPrefix}${new Date().getUTCFullYear()}1001`;

  async function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setFormError(t.businessProfile.logoInvalidType);
      return;
    }

    setFormError(null);
    setIsProcessingLogo(true);
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setValue("logoData", dataUrl, { shouldDirty: true });
    } catch {
      setFormError(t.businessProfile.logoProcessFailed);
    } finally {
      setIsProcessingLogo(false);
    }
  }

  async function onSubmit(values: BusinessProfileValues) {
    setFormError(null);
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
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="5">
        <Field.Root>
          <Field.Label textStyle="md">
            {t.businessProfile.logoLabel}
          </Field.Label>
          <HStack gap="4" wrap="wrap">
            {watchedLogoData ? (
              <Box
                boxSize="16"
                rounded="lg"
                borderWidth="1px"
                overflow="hidden"
                bg="bg.subtle"
              >
                <Image
                  src={watchedLogoData}
                  alt={t.businessProfile.logoAlt}
                  w="full"
                  h="full"
                  objectFit="contain"
                />
              </Box>
            ) : (
              <Center
                boxSize="16"
                rounded="lg"
                borderWidth="1px"
                borderStyle="dashed"
                color="fg.muted"
                bg="bg.subtle"
              >
                <Building2 size={24} />
              </Center>
            )}
            <Stack gap="2">
              <HStack gap="2" wrap="wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={handleLogoChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={isProcessingLogo}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  {watchedLogoData
                    ? t.businessProfile.changeLogo
                    : t.businessProfile.uploadLogo}
                </Button>
                {watchedLogoData && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    colorPalette="red"
                    disabled={isProcessingLogo}
                    onClick={() =>
                      setValue("logoData", null, { shouldDirty: true })
                    }
                  >
                    <Trash2 size={14} />
                    {t.businessProfile.removeLogo}
                  </Button>
                )}
              </HStack>
            </Stack>
          </HStack>
        </Field.Root>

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

        <SimpleGrid columns={{ base: 1, md: 2 }} gap="4" alignItems="start">
          <Field.Root invalid={!!errors.billPrefix}>
            <Field.Label textStyle="md">
              {t.businessProfile.billPrefixLabel}
            </Field.Label>
            <Input
              size="lg"
              type="text"
              placeholder={t.businessProfile.billPrefixPlaceholder}
              {...register("billPrefix")}
            />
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

        <HStack justify="flex-start">
          <Button
            type="submit"
            size="lg"
            loading={isSubmitting}
            disabled={!isDirty || isProcessingLogo}
          >
            {t.businessProfile.saveChanges}
          </Button>
        </HStack>
      </Stack>
    </form>
  );
}
