"use client";

import { useEffect } from "react";
import { Button, Card, Center, Heading, HStack, Stack, Text } from "@chakra-ui/react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { formatMessage } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";

/**
 * Reusable Chakra UI error boundary fallback rendered when a Next.js route
 * segment throws during server rendering or client navigation.
 */
export function RouteErrorFallback({
  error,
  retry,
  title,
  description,
  fullScreen = false,
}: {
  error: unknown;
  retry: () => void;
  title?: string;
  description?: string;
  fullScreen?: boolean;
}) {
  const { t } = useLanguage();

  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
      ? (error as { digest: string }).digest
      : null;

  const content = (
    <Card.Root variant="outline" bg="bg.panel" maxW="md" w="full">
      <Card.Body>
        <Stack gap="4" align="flex-start">
          <HStack gap="2.5" color="fg.error">
            <AlertCircle size={20} />
            <Heading as="h2" size="md">
              {title ?? t.common.errorTitle}
            </Heading>
          </HStack>
          <Text textStyle="sm" color="fg.muted">
            {description ?? t.common.errorDescription}
          </Text>
          {digest && (
            <Text textStyle="xs" color="fg.subtle" fontFamily="mono">
              {formatMessage(t.common.errorReference, { digest })}
            </Text>
          )}
          <Button size="sm" onClick={() => retry()}>
            <RotateCcw size={16} />
            {t.common.tryAgain}
          </Button>
        </Stack>
      </Card.Body>
    </Card.Root>
  );

  if (fullScreen) {
    return (
      <Center minH="100svh" px="4" py="8">
        {content}
      </Center>
    );
  }

  return (
    <Center py="12" px="4" w="full">
      {content}
    </Center>
  );
}
