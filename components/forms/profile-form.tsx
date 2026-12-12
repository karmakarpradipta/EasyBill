"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Avatar,
  Button,
  Field,
  HStack,
  Input,
  Separator,
  Stack,
} from "@chakra-ui/react";
import { Trash2, Upload } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { createStrongPasswordSchema } from "@/lib/password";
import { useLanguage } from "@/components/language-provider";
import { OtpVerificationDialog } from "@/components/ui/otp-verification-dialog";
import { PageSection } from "@/components/ui/page-section";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrength } from "@/components/ui/password-strength";
import { toaster } from "@/components/ui/toaster";

interface ProfileValues {
  name: string;
}

interface PasswordValues {
  password: string;
  confirmPassword: string;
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

  const passwordSchema = useMemo(
    () =>
      z
        .object({
          password: createStrongPasswordSchema(t.validation),
          confirmPassword: z
            .string()
            .min(1, t.validation.confirmPasswordRequired),
        })
        .refine((data) => data.password === data.confirmPassword, {
          message: t.validation.passwordsMismatch,
          path: ["confirmPassword"],
        }),
    [t.validation],
  );

  const [imageUrl, setImageUrl] = useState<string | null>(user.image);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isRemovingImage, setIsRemovingImage] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [pendingPassword, setPendingPassword] = useState<string | null>(null);
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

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

  const {
    control: passwordControl,
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors, isSubmitting: isRequestingOtp },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const watchedName = useWatch({ control, name: "name" });
  const watchedPassword = useWatch({
    control: passwordControl,
    name: "password",
  });
  const currentName = watchedName || user.name;

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setProfileError(null);
    setIsUploadingImage(true);
    try {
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
      setProfileError(message);
      toaster.create({
        title: t.profile.photoUploadFailedTitle,
        description: message,
        type: "error",
      });
    } finally {
      setIsUploadingImage(false);
    }
  }

  async function handleRemoveImage() {
    setProfileError(null);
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
      setProfileError(message);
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

  async function sendPasswordResetOtp() {
    const { error } = await authClient.emailOtp.requestPasswordReset({
      email: user.email,
    });
    if (error) {
      throw new Error(error.message || t.auth.sendCodeFailedDefault);
    }
  }

  async function onRequestPasswordUpdate(values: PasswordValues) {
    setPasswordError(null);
    try {
      await sendPasswordResetOtp();
      setPendingPassword(values.password);
      setIsOtpOpen(true);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t.auth.sendCodeFailedDefault;
      setPasswordError(message);
      toaster.create({
        title: t.auth.couldNotSendCodeTitle,
        description: message,
        type: "error",
      });
    }
  }

  async function handleVerifyPasswordOtp(otp: string) {
    if (!pendingPassword) {
      throw new Error(t.profile.missingPasswordError);
    }

    const { error } = await authClient.emailOtp.resetPassword({
      email: user.email,
      otp,
      password: pendingPassword,
    });

    if (error) {
      throw new Error(error.message || t.profile.invalidOtpError);
    }

    toaster.create({
      title: t.auth.passwordUpdatedTitle,
      description: t.auth.passwordUpdatedDescription,
      type: "success",
    });
    setIsOtpOpen(false);
    setPendingPassword(null);
    resetPasswordForm();
  }

  return (
    <Stack gap="8">
      <PageSection
        title={t.profile.photoTitle}
        description={t.profile.photoDescription}
      >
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
              loading={isUploadingImage}
              disabled={isRemovingImage}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} />
              {imageUrl ? t.profile.changePhoto : t.profile.uploadPhoto}
            </Button>
            {imageUrl && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                colorPalette="red"
                loading={isRemovingImage}
                disabled={isUploadingImage}
                onClick={handleRemoveImage}
              >
                <Trash2 size={16} />
                {t.profile.removePhoto}
              </Button>
            )}
          </HStack>
        </HStack>
      </PageSection>

      <Separator />

      <PageSection
        title={t.profile.detailsTitle}
        description={t.profile.detailsDescription}
      >
        <form onSubmit={handleSubmit(onSaveProfile)} noValidate>
          <Stack gap="5">
            <Field.Root invalid={!!errors.name}>
              <Field.Label textStyle="md">{t.profile.nameLabel}</Field.Label>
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
        <form
          onSubmit={handlePasswordSubmit(onRequestPasswordUpdate)}
          noValidate
        >
          <Stack gap="5">
            <Field.Root invalid={!!passwordErrors.password}>
              <Field.Label textStyle="md">
                {t.profile.newPasswordLabel}
              </Field.Label>
              <PasswordInput
                size="lg"
                placeholder={t.profile.newPasswordPlaceholder}
                autoComplete="new-password"
                {...registerPassword("password")}
              />
              <Field.ErrorText textStyle="sm">
                {passwordErrors.password?.message}
              </Field.ErrorText>
              <PasswordStrength password={watchedPassword ?? ""} />
            </Field.Root>

            <Field.Root invalid={!!passwordErrors.confirmPassword}>
              <Field.Label textStyle="md">
                {t.profile.confirmPasswordLabel}
              </Field.Label>
              <PasswordInput
                size="lg"
                placeholder={t.profile.confirmPasswordPlaceholder}
                autoComplete="new-password"
                {...registerPassword("confirmPassword")}
              />
              <Field.ErrorText textStyle="sm">
                {passwordErrors.confirmPassword?.message}
              </Field.ErrorText>
            </Field.Root>

            {passwordError && (
              <Alert.Root status="error" size="md">
                <Alert.Indicator />
                <Alert.Title textStyle="sm">{passwordError}</Alert.Title>
              </Alert.Root>
            )}

            <HStack justify="flex-start">
              <Button type="submit" size="lg" loading={isRequestingOtp}>
                {t.profile.updatePasswordButton}
              </Button>
            </HStack>
          </Stack>
        </form>
      </PageSection>

      <OtpVerificationDialog
        open={isOtpOpen}
        onOpenChange={(open) => {
          setIsOtpOpen(open);
          if (!open) setPendingPassword(null);
        }}
        email={user.email}
        onVerify={handleVerifyPasswordOtp}
        onResend={sendPasswordResetOtp}
      />
    </Stack>
  );
}
