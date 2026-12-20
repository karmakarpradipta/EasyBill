"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  chakra,
  Dialog,
  Field,
  IconButton,
  Portal,
  Stack,
} from "@chakra-ui/react";
import { X } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { createStrongPasswordSchema } from "@/lib/password";
import { useLanguage } from "@/components/language-provider";
import { OtpDialogBody } from "@/components/ui/otp-verification-dialog";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordStrength } from "@/components/ui/password-strength";
import { toaster } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

interface PasswordValues {
  password: string;
  confirmPassword: string;
}

function UpdatePasswordDialogBody({
  email,
  onClose,
  onSuccessClose,
  onBusyChange,
}: {
  email: string;
  onClose: () => void;
  onSuccessClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { t } = useLanguage();
  const [pendingPassword, setPendingPassword] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isOtpBusy, setIsOtpBusy] = useState(false);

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

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting: isRequestingOtp },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const watchedPassword = useWatch({ control, name: "password" });
  const isBusy = isRequestingOtp || isOtpBusy;

  useEffect(() => {
    onBusyChange(isBusy);
    return () => onBusyChange(false);
  }, [isBusy, onBusyChange]);

  async function sendPasswordResetOtp() {
    const { error } = await authClient.emailOtp.requestPasswordReset({
      email,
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
      email,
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
    onSuccessClose();
  }

  if (pendingPassword) {
    return (
      <OtpDialogBody
        email={email}
        onVerify={handleVerifyPasswordOtp}
        onResend={sendPasswordResetOtp}
        onClose={() => {
          setPasswordError(null);
          setPendingPassword(null);
        }}
        onBusyChange={setIsOtpBusy}
      />
    );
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
        <Dialog.Title textStyle="xl">{t.profile.passwordTitle}</Dialog.Title>
        <Tooltip content={t.common.close}>
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t.common.close}
            disabled={isBusy}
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
        onSubmit={handleSubmit(onRequestPasswordUpdate)}
        noValidate
      >
        <Dialog.Body px="6" py="6">
          <Stack gap="5">
            <Field.Root required invalid={!!errors.password}>
              <Field.Label textStyle="md">
                {t.profile.newPasswordLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <PasswordInput
                size="lg"
                placeholder={t.profile.newPasswordPlaceholder}
                autoComplete="new-password"
                {...register("password")}
              />
              <Field.ErrorText textStyle="sm">
                {errors.password?.message}
              </Field.ErrorText>
              <PasswordStrength password={watchedPassword ?? ""} />
            </Field.Root>

            <Field.Root required invalid={!!errors.confirmPassword}>
              <Field.Label textStyle="md">
                {t.profile.confirmPasswordLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <PasswordInput
                size="lg"
                placeholder={t.profile.confirmPasswordPlaceholder}
                autoComplete="new-password"
                {...register("confirmPassword")}
              />
              <Field.ErrorText textStyle="sm">
                {errors.confirmPassword?.message}
              </Field.ErrorText>
            </Field.Root>

            {passwordError && (
              <Alert.Root status="error" size="md">
                <Alert.Indicator />
                <Alert.Title textStyle="sm">{passwordError}</Alert.Title>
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
            disabled={isBusy}
            onClick={onClose}
          >
            {t.common.cancel}
          </Button>
          <Button type="submit" size="lg" loading={isRequestingOtp}>
            {t.profile.updatePasswordButton}
          </Button>
        </Dialog.Footer>
      </chakra.form>
    </>
  );
}

/**
 * Two-step password update modal (new password + strength check -> email OTP verification).
 */
export function UpdatePasswordDialog({
  open,
  onOpenChange,
  email,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
}) {
  const [isBusy, setIsBusy] = useState(false);

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen && isBusy) return;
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
          <Dialog.Content
            rounded="xl"
            bg={{ _light: "white", _dark: "gray.900" }}
            borderWidth="1px"
            borderColor="border"
          >
            {open && (
              <UpdatePasswordDialogBody
                email={email}
                onClose={() => handleDialogOpenChange(false)}
                onSuccessClose={() => onOpenChange(false)}
                onBusyChange={setIsBusy}
              />
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
