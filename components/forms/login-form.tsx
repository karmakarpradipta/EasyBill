"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Field,
  HStack,
  Input,
  Link,
  Stack,
} from "@chakra-ui/react";
import { signInUser } from "@/server/users";
import { useLanguage } from "@/components/language-provider";
import { PasswordInput } from "@/components/ui/password-input";
import { toaster } from "@/components/ui/toaster";

interface LoginValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

export function LoginForm() {
  const router = useRouter();
  const { t } = useLanguage();
  const [formError, setFormError] = useState<string | null>(null);

  const loginSchema = useMemo(
    () =>
      z.object({
        email: z.string().trim().email(t.validation.invalidEmail),
        password: z.string().min(1, t.validation.passwordRequired),
        rememberMe: z.boolean(),
      }),
    [t.validation.invalidEmail, t.validation.passwordRequired],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: false,
    },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    const result = await signInUser(
      values.email,
      values.password,
      values.rememberMe,
    );

    if (!result.success) {
      setFormError(result.message);
      toaster.create({
        title: t.auth.signInFailedTitle,
        description: result.message,
        type: "error",
      });
      return;
    }

    toaster.create({
      title: t.auth.signedInToast,
      type: "success",
    });
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <Card.Root size="lg">
      <Card.Header textAlign="center">
        <Card.Title textStyle="2xl">{t.auth.loginTitle}</Card.Title>
        <Card.Description textStyle="md">
          {t.auth.loginDescription}
        </Card.Description>
      </Card.Header>
      <Card.Body>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack gap="5">
            <Field.Root required invalid={!!errors.email}>
              <Field.Label textStyle="md">
                {t.auth.emailLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <Input
                size="xl"
                type="email"
                placeholder={t.auth.emailPlaceholder}
                autoComplete="email"
                {...register("email")}
              />
              <Field.ErrorText textStyle="sm">
                {errors.email?.message}
              </Field.ErrorText>
            </Field.Root>
            <Field.Root required invalid={!!errors.password}>
              <Field.Label textStyle="md">
                {t.auth.passwordLabel}
                <Field.RequiredIndicator />
              </Field.Label>
              <PasswordInput
                size="xl"
                placeholder={t.auth.passwordPlaceholder}
                autoComplete="current-password"
                {...register("password")}
              />
              <Field.ErrorText textStyle="sm">
                {errors.password?.message}
              </Field.ErrorText>
            </Field.Root>
            <HStack justify="space-between" wrap="wrap" gap="3">
              <Controller
                control={control}
                name="rememberMe"
                render={({ field }) => (
                  <Checkbox.Root
                    checked={field.value}
                    onCheckedChange={({ checked }) => field.onChange(!!checked)}
                    size="lg"
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label>{t.auth.rememberMe}</Checkbox.Label>
                  </Checkbox.Root>
                )}
              />
              <Link
                asChild
                textStyle="md"
                fontWeight="semibold"
                color="fg"
                textDecoration="underline"
                textUnderlineOffset="4px"
              >
                <NextLink href="/forgot-password">
                  {t.auth.forgotPassword}
                </NextLink>
              </Link>
            </HStack>
            {formError && (
              <Alert.Root status="error" size="md">
                <Alert.Indicator />
                <Alert.Title textStyle="sm">{formError}</Alert.Title>
              </Alert.Root>
            )}
            <Button type="submit" size="xl" w="full" loading={isSubmitting}>
              {t.auth.loginButton}
            </Button>
          </Stack>
        </form>
      </Card.Body>
    </Card.Root>
  );
}
