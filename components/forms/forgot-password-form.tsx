"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Link,
  Stack,
  Text,
} from "@chakra-ui/react";
import { authClient } from "@/lib/auth-client";
import { formatMessage } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";
import { OtpPasswordResetForm } from "@/components/forms/otp-password-reset-form";
import { toaster } from "@/components/ui/toaster";

interface EmailValues {
  email: string;
}

export function ForgotPasswordForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const emailSchema = useMemo(
    () =>
      z.object({
        email: z.string().trim().email(t.validation.invalidEmail),
      }),
    [t.validation.invalidEmail],
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });

  async function onRequestOtp(values: EmailValues) {
    setFormError(null);
    const { error } = await authClient.emailOtp.requestPasswordReset({
      email: values.email,
    });

    if (error) {
      const message = error.message || t.auth.sendCodeFailedDefault;
      setFormError(message);
      toaster.create({
        title: t.auth.couldNotSendCodeTitle,
        description: message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.auth.codeSentTitle,
      description: formatMessage(t.auth.codeSentIfExists, {
        email: values.email,
      }),
      type: "success",
    });
    setTargetEmail(values.email);
  }

  return (
    <Card.Root>
      <Card.Header textAlign="center">
        <Card.Title fontSize="xl">
          {targetEmail ? t.auth.forgotTitleOtp : t.auth.forgotTitle}
        </Card.Title>
        <Card.Description>
          {targetEmail
            ? t.auth.forgotDescriptionOtp
            : t.auth.forgotDescription}
        </Card.Description>
      </Card.Header>
      <Card.Body>
        {targetEmail ? (
          <Stack gap="4">
            <OtpPasswordResetForm
              email={targetEmail}
              submitLabel={t.auth.resetPasswordButton}
              onSuccess={() => router.push("/login")}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setTargetEmail(null)}
            >
              {t.auth.useDifferentEmail}
            </Button>
          </Stack>
        ) : (
          <form onSubmit={handleSubmit(onRequestOtp)} noValidate>
            <Stack gap="4">
              <Field.Root required invalid={!!errors.email}>
                <Field.Label>
                  {t.auth.emailLabel}
                  <Field.RequiredIndicator />
                </Field.Label>
                <Input
                  type="email"
                  placeholder={t.auth.emailPlaceholder}
                  autoComplete="email"
                  {...register("email")}
                />
                <Field.ErrorText>{errors.email?.message}</Field.ErrorText>
              </Field.Root>

              {formError && (
                <Alert.Root status="error" size="sm">
                  <Alert.Indicator />
                  <Alert.Title>{formError}</Alert.Title>
                </Alert.Root>
              )}

              <Button type="submit" w="full" loading={isSubmitting}>
                {t.auth.sendCodeButton}
              </Button>
            </Stack>
          </form>
        )}

        <Text textAlign="center" fontSize="sm" color="fg.muted" mt="4">
          {t.auth.rememberPasswordPrompt}{" "}
          <Link
            asChild
            color="fg"
            textDecoration="underline"
            textUnderlineOffset="4px"
          >
            <NextLink href="/login">{t.auth.backToLogin}</NextLink>
          </Link>
        </Text>
      </Card.Body>
    </Card.Root>
  );
}
