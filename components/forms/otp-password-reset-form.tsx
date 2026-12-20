"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  Field,
  HStack,
  PinInput,
  Stack,
  Text,
} from "@chakra-ui/react";
import { authClient } from "@/lib/auth-client";
import { formatMessage } from "@/lib/i18n";
import { createStrongPasswordSchema } from "@/lib/password";
import { useLanguage } from "@/components/language-provider";
import { PasswordInput } from "@/components/ui/password-input";
import { toaster } from "@/components/ui/toaster";

interface ResetValues {
  otp: string;
  password: string;
  confirmPassword: string;
}

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Shared 6-digit email OTP verification + new password form used by both
 * `/forgot-password` and `/dashboard/profile`.
 */
export function OtpPasswordResetForm({
  email,
  submitLabel,
  onSuccess,
  initialCooldown = RESEND_COOLDOWN_SECONDS,
}: {
  email: string;
  submitLabel?: string;
  onSuccess?: () => void;
  initialCooldown?: number;
}) {
  const { t } = useLanguage();
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [isResending, setIsResending] = useState(false);

  const resetSchema = useMemo(
    () =>
      z
        .object({
          otp: z.string().regex(/^\d{6}$/, t.validation.otpDigits),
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
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      otp: "",
      password: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleResend() {
    setFormError(null);
    setIsResending(true);
    const { error } = await authClient.emailOtp.requestPasswordReset({ email });
    setIsResending(false);

    if (error) {
      const message = error.message || t.otpDialog.resendFailedDefault;
      setFormError(message);
      toaster.create({
        title: t.auth.couldNotSendCodeTitle,
        description: message,
        type: "error",
      });
      return;
    }

    setCooldown(RESEND_COOLDOWN_SECONDS);
    toaster.create({
      title: t.auth.codeSentTitle,
      description: formatMessage(t.auth.enterCodeSentTo, { email }),
      type: "success",
    });
  }

  async function onSubmit(values: ResetValues) {
    setFormError(null);
    const { error } = await authClient.emailOtp.resetPassword({
      email,
      otp: values.otp,
      password: values.password,
    });

    if (error) {
      const message = error.message || t.auth.resetFailedDefault;
      setFormError(message);
      toaster.create({
        title: t.auth.passwordUpdateFailedTitle,
        description: message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.auth.passwordUpdatedTitle,
      description: t.auth.passwordUpdatedDescription,
      type: "success",
    });
    reset();
    onSuccess?.();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Stack gap="4">
        <Field.Root required invalid={!!errors.otp}>
          <HStack justify="space-between" w="full" wrap="wrap" gap="2">
            <Field.Label textStyle="md">
              {t.auth.verificationCodeLabel}
              <Field.RequiredIndicator />
            </Field.Label>
            <Button
              type="button"
              variant="plain"
              size="sm"
              color="fg.muted"
              disabled={cooldown > 0 || isResending}
              onClick={handleResend}
            >
              {isResending
                ? t.auth.sending
                : cooldown > 0
                  ? formatMessage(t.auth.resendIn, { seconds: cooldown })
                  : t.auth.resendCode}
            </Button>
          </HStack>
          <Controller
            control={control}
            name="otp"
            render={({ field }) => (
              <PinInput.Root
                otp
                size={{ base: "md", sm: "lg" }}
                value={Array.from({ length: 6 }, (_, i) => field.value[i] ?? "")}
                onValueChange={(details) => field.onChange(details.valueAsString)}
              >
                <PinInput.HiddenInput />
                <PinInput.Control gap={{ base: "1.5", sm: "2" }}>
                  {[0, 1, 2, 3, 4, 5].map((index) => (
                    <PinInput.Input key={index} index={index} />
                  ))}
                </PinInput.Control>
              </PinInput.Root>
            )}
          />
          <Text textStyle="sm" color="fg.muted">
            {formatMessage(t.auth.enterCodeSentTo, { email })}
          </Text>
          <Field.ErrorText textStyle="sm">{errors.otp?.message}</Field.ErrorText>
        </Field.Root>

        <Field.Root required invalid={!!errors.password}>
          <Field.Label textStyle="md">
            {t.auth.newPasswordLabel}
            <Field.RequiredIndicator />
          </Field.Label>
          <PasswordInput
            size="lg"
            placeholder={t.auth.newPasswordPlaceholder}
            autoComplete="new-password"
            {...register("password")}
          />
          <Field.ErrorText textStyle="sm">
            {errors.password?.message}
          </Field.ErrorText>
        </Field.Root>

        <Field.Root required invalid={!!errors.confirmPassword}>
          <Field.Label textStyle="md">
            {t.auth.confirmNewPasswordLabel}
            <Field.RequiredIndicator />
          </Field.Label>
          <PasswordInput
            size="lg"
            placeholder={t.auth.confirmNewPasswordPlaceholder}
            autoComplete="new-password"
            {...register("confirmPassword")}
          />
          <Field.ErrorText textStyle="sm">
            {errors.confirmPassword?.message}
          </Field.ErrorText>
        </Field.Root>

        {formError && (
          <Alert.Root status="error" size="md">
            <Alert.Indicator />
            <Alert.Title textStyle="sm">{formError}</Alert.Title>
          </Alert.Root>
        )}

        <Button type="submit" size="lg" w="full" loading={isSubmitting}>
          {submitLabel ?? t.profile.updatePasswordButton}
        </Button>
      </Stack>
    </form>
  );
}
