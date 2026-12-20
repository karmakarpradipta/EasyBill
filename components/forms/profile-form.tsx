"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Avatar,
  Box,
  Button,
  Field,
  HStack,
  IconButton,
  Input,
  Separator,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { KeyRound, Trash2, Upload } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { AVATAR_PRESETS } from "@/lib/avatar-presets";
import { useLanguage } from "@/components/language-provider";
import { PageSection } from "@/components/ui/page-section";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

const AvatarAdjustDialog = dynamic(
  () =>
    import("@/components/ui/avatar-picker-dialog").then(
      (mod) => mod.AvatarAdjustDialog,
    ),
  { ssr: false },
);

const UpdatePasswordDialog = dynamic(
  () =>
    import("@/components/ui/update-password-dialog").then(
      (mod) => mod.UpdatePasswordDialog,
    ),
  { ssr: false },
);

interface ProfileValues {
  name: string;
}

export interface ProfileUser {
  name: string;
  email: string;
  image: string | null;
}

export function ProfileForm({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const profileSchema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(2, t.validation.nameMin),
      }),
    [t.validation.nameMin],
  );

  const [imageUrl, setImageUrl] = useState<string | null>(user.image);
  const [pendingCropSrc, setPendingCropSrc] = useState<string | null>(null);
  const [applyingPresetId, setApplyingPresetId] = useState<string | null>(null);
  const [isRemovingImage, setIsRemovingImage] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pendingCropSrc) {
        URL.revokeObjectURL(pendingCropSrc);
      }
    };
  }, [pendingCropSrc]);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name,
    },
  });

  const watchedName = useWatch({ control, name: "name" });
  const currentName = watchedName || user.name;

  const ACCEPTED_AVATAR_TYPES = new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
  ]);
  const MAX_PRE_CROP_BYTES = 20 * 1024 * 1024;

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setPhotoError(null);
    if (!ACCEPTED_AVATAR_TYPES.has(file.type)) {
      setPhotoError(t.profile.avatarInvalidFileType);
      return;
    }
    if (file.size === 0 || file.size > MAX_PRE_CROP_BYTES) {
      setPhotoError(t.profile.avatarFileTooLarge);
      return;
    }

    setPendingCropSrc(URL.createObjectURL(file));
  }

  async function handleSelectPreset(presetId: string) {
    if (applyingPresetId || isRemovingImage) return;
    setPhotoError(null);
    setApplyingPresetId(presetId);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ presetId }),
      });
      const data = (await response.json()) as {
        image?: string;
        error?: string;
      };

      if (!response.ok || !data.image) {
        throw new Error(data.error || t.profile.photoUploadFailedDefault);
      }

      setImageUrl(data.image);
      toaster.create({
        title: t.profile.photoUpdated,
        type: "success",
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t.profile.photoUploadFailedDefault;
      setPhotoError(message);
      toaster.create({
        title: t.profile.photoUploadFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      setApplyingPresetId(null);
    }
  }

  async function handleUploadCroppedFile(file: File) {
    setPhotoError(null);
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/api/profile/avatar", {
      method: "POST",
      body: formData,
    });
    const data = (await response.json()) as {
      image?: string;
      error?: string;
    };

    if (!response.ok || !data.image) {
      const message = data.error || t.profile.photoUploadFailedDefault;
      setPhotoError(message);
      toaster.create({
        title: t.profile.photoUploadFailedTitle,
        description: message,
        type: "error",
      });
      throw new Error(message);
    }

    setImageUrl(data.image);
    toaster.create({
      title: t.profile.photoUpdated,
      type: "success",
    });
    router.refresh();
  }

  async function handleRemoveImage() {
    setPhotoError(null);
    setIsRemovingImage(true);
    try {
      const response = await fetch("/api/profile/avatar", {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(data.error || t.profile.photoRemoveFailedDefault);
      }

      setImageUrl(null);
      toaster.create({
        title: t.profile.photoRemoved,
        type: "success",
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : t.profile.photoRemoveFailedDefault;
      setPhotoError(message);
      toaster.create({
        title: t.profile.photoRemoveFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      setIsRemovingImage(false);
    }
  }

  async function onSaveProfile(values: ProfileValues) {
    setProfileError(null);
    const { error } = await authClient.updateUser({
      name: values.name,
    });

    if (error) {
      const message = error.message || t.profile.profileUpdateFailedDefault;
      setProfileError(message);
      toaster.create({
        title: t.profile.profileUpdateFailedTitle,
        description: message,
        type: "error",
      });
      return;
    }

    reset({ name: values.name });
    toaster.create({
      title: t.profile.profileUpdated,
      type: "success",
    });
    router.refresh();
  }

  return (
    <Stack gap="8">
      <PageSection
        title={t.profile.photoTitle}
        description={t.profile.photoDescription}
      >
        <Stack gap="5">
          <HStack gap="5" wrap="wrap">
            <Avatar.Root size="2xl">
              {imageUrl && <Avatar.Image src={imageUrl} alt={currentName} />}
              <Avatar.Fallback name={currentName} />
            </Avatar.Root>
            <HStack gap="2" wrap="wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isRemovingImage || applyingPresetId !== null}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
                {imageUrl ? t.profile.changePhoto : t.profile.uploadPhoto}
              </Button>
              {imageUrl && (
                <Tooltip content={t.profile.removePhoto} showArrow openDelay={150}>
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="md"
                    colorPalette="red"
                    aria-label={t.profile.removePhoto}
                    loading={isRemovingImage}
                    disabled={applyingPresetId !== null}
                    onClick={() => void handleRemoveImage()}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </Tooltip>
              )}
            </HStack>
          </HStack>

          <Stack gap="2.5">
            <Text textStyle="sm" color="fg.muted">
              {t.profile.defaultAvatarsHeading}
            </Text>
            <HStack gap="3" wrap="wrap">
              {AVATAR_PRESETS.map((preset) => {
                const isSelected = imageUrl === preset.url;
                const isBusy = applyingPresetId === preset.id;
                const label = t.profile[preset.labelKey];
                return (
                  <Tooltip key={preset.id} content={label}>
                    <Box
                      asChild
                      pos="relative"
                      rounded="full"
                      cursor={
                        applyingPresetId !== null || isRemovingImage
                          ? "not-allowed"
                          : "pointer"
                      }
                      outlineWidth={isSelected ? "2px" : "0"}
                      outlineStyle="solid"
                      outlineColor="colorPalette.solid"
                      outlineOffset="2px"
                      opacity={isBusy ? 0.65 : 1}
                      transition="transform 0.15s ease"
                      _hover={{
                        transform:
                          applyingPresetId !== null || isRemovingImage
                            ? undefined
                            : "scale(1.06)",
                      }}
                    >
                      <button
                        type="button"
                        aria-label={label}
                        aria-pressed={isSelected}
                        disabled={
                          isSelected ||
                          applyingPresetId !== null ||
                          isRemovingImage
                        }
                        onClick={() => void handleSelectPreset(preset.id)}
                      >
                        <Avatar.Root size="xl">
                          <Avatar.Image src={preset.url} alt={label} />
                          <Avatar.Fallback name={label} />
                        </Avatar.Root>
                        {isBusy && (
                          <Box
                            pos="absolute"
                            inset="0"
                            display="flex"
                            alignItems="center"
                            justifyContent="center"
                            bg="blackAlpha.400"
                            rounded="full"
                          >
                            <Spinner size="xs" color="white" />
                          </Box>
                        )}
                      </button>
                    </Box>
                  </Tooltip>
                );
              })}
            </HStack>
          </Stack>

          {photoError && (
            <Alert.Root status="error" size="md">
              <Alert.Indicator />
              <Alert.Title textStyle="sm">{photoError}</Alert.Title>
            </Alert.Root>
          )}
        </Stack>
      </PageSection>

      <Separator />

      <PageSection
        title={t.profile.detailsTitle}
        description={t.profile.detailsDescription}
      >
        <form onSubmit={handleSubmit(onSaveProfile)} noValidate>
          <Stack gap="5">
            <Field.Root required invalid={!!errors.name}>
              <Field.Label textStyle="md">
                {t.profile.nameLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <Input
                size="lg"
                type="text"
                placeholder={t.profile.namePlaceholder}
                autoComplete="name"
                {...register("name")}
              />
              <Field.ErrorText textStyle="sm">
                {errors.name?.message}
              </Field.ErrorText>
            </Field.Root>

            <Field.Root disabled>
              <Field.Label textStyle="md">{t.profile.emailLabel}</Field.Label>
              <Input size="lg" type="email" value={user.email} readOnly />
            </Field.Root>

            {profileError && (
              <Alert.Root status="error" size="md">
                <Alert.Indicator />
                <Alert.Title textStyle="sm">{profileError}</Alert.Title>
              </Alert.Root>
            )}

            <HStack justify="flex-start">
              <Button
                type="submit"
                size="lg"
                loading={isSubmitting}
                disabled={!isDirty}
              >
                {t.profile.saveChanges}
              </Button>
            </HStack>
          </Stack>
        </form>
      </PageSection>

      <Separator />

      <PageSection
        title={t.profile.passwordTitle}
        description={t.profile.passwordDescription}
      >
        <HStack justify="flex-start">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => setIsPasswordModalOpen(true)}
          >
            <KeyRound size={16} />
            {t.profile.updatePasswordButton}
          </Button>
        </HStack>
      </PageSection>

      {pendingCropSrc ? (
        <AvatarAdjustDialog
          imageSrc={pendingCropSrc}
          onClose={() => setPendingCropSrc(null)}
          onSaveCroppedFile={handleUploadCroppedFile}
        />
      ) : null}

      {isPasswordModalOpen ? (
        <UpdatePasswordDialog
          open={isPasswordModalOpen}
          onOpenChange={setIsPasswordModalOpen}
          email={user.email}
        />
      ) : null}
    </Stack>
  );
}
