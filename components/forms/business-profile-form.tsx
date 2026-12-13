"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Box,
  Button,
  Field,
  FileUpload,
  Float,
  HStack,
  Image,
  Input,
  RadioGroup,
  SimpleGrid,
  Stack,
  Textarea,
  useFileUploadContext,
  type FileUploadFileChangeDetails,
} from "@chakra-ui/react";
import { FileImage, X } from "lucide-react";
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

function BusinessLogoList({
  savedLogoData,
  logoAlt,
  removeLabel,
  onRemoveSavedLogo,
}: {
  savedLogoData: string | null;
  logoAlt: string;
  removeLabel: string;
  onRemoveSavedLogo: () => void;
}) {
  const fileUpload = useFileUploadContext();
  const files = fileUpload.acceptedFiles;

  if (files.length === 0) {
    if (!savedLogoData) return null;

    return (
      <Box
        pos="relative"
        bg="bg"
        borderRadius="l2"
        borderWidth="1px"
        display="flex"
        alignItems="center"
        justifyContent="center"
        w="auto"
        boxSize="20"
        p="2"
      >
        <Image
          src={savedLogoData}
          alt={logoAlt}
          w="full"
          h="full"
          objectFit="contain"
        />
        <Float placement="top-end">
          <Box
            asChild
            display="flex"
            alignItems="center"
            justifyContent="center"
            boxSize="4"
            p="2px"
            cursor="button"
            layerStyle="fill.solid"
          >
            <button
              type="button"
              aria-label={removeLabel}
              onClick={onRemoveSavedLogo}
            >
              <X />
            </button>
          </Box>
        </Float>
      </Box>
    );
  }

  return (
    <FileUpload.ItemGroup>
      {files.map((file) => (
        <FileUpload.Item
          w="auto"
          boxSize="20"
          p="2"
          file={file}
          key={file.name}
        >
          <FileUpload.ItemPreviewImage w="full" h="full" objectFit="contain" />
          <Float placement="top-end">
            <FileUpload.ItemDeleteTrigger
              boxSize="4"
              layerStyle="fill.solid"
              aria-label={removeLabel}
            >
              <X />
            </FileUpload.ItemDeleteTrigger>
          </Float>
        </FileUpload.Item>
      ))}
    </FileUpload.ItemGroup>
  );
}

export function BusinessProfileForm({
  initialProfile,
}: {
  initialProfile: BusinessProfileData;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [logoFiles, setLogoFiles] = useState<File[]>([]);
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
          .toUpperCase()
          .min(1, t.validation.billPrefixRequired)
          .max(4, t.validation.billPrefixMax)
          .regex(/^[A-Za-z0-9]+$/, t.validation.billPrefixNoSpaces),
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
  const previewPrefix =
    watchedPrefix.trim().replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) ||
    "INV";
  const nowIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const exampleBillNumber = `${previewPrefix}-${nowIst.slice(2, 4)}-${nowIst.slice(5, 7)}-00001`;

  async function handleLogoChange(details: FileUploadFileChangeDetails) {
    if (details.rejectedFiles.length > 0) {
      setFormError(t.businessProfile.logoInvalidType);
      return;
    }

    const file = details.acceptedFiles[0];
    if (!file) {
      setLogoFiles([]);
      setValue("logoData", null, { shouldDirty: true });
      return;
    }

    if (file === logoFiles[0]) {
      return;
    }

    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setLogoFiles([]);
      setFormError(t.businessProfile.logoInvalidType);
      return;
    }

    setLogoFiles([file]);
    setFormError(null);
    setIsProcessingLogo(true);
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setValue("logoData", dataUrl, { shouldDirty: true });
    } catch {
      setLogoFiles([]);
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
    setLogoFiles([]);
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
          <FileUpload.Root
            accept={["image/png", "image/jpeg", "image/webp"]}
            maxFiles={1}
            acceptedFiles={logoFiles}
            onFileChange={handleLogoChange}
            disabled={isProcessingLogo}
          >
            <FileUpload.HiddenInput />
            <FileUpload.Trigger asChild>
              <Button variant="outline" size="sm" loading={isProcessingLogo}>
                <FileImage />
                {watchedLogoData
                  ? t.businessProfile.changeLogo
                  : t.businessProfile.uploadLogo}
              </Button>
            </FileUpload.Trigger>
            <BusinessLogoList
              savedLogoData={watchedLogoData}
              logoAlt={t.businessProfile.logoAlt}
              removeLabel={t.businessProfile.removeLogo}
              onRemoveSavedLogo={() =>
                setValue("logoData", null, { shouldDirty: true })
              }
            />
          </FileUpload.Root>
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
