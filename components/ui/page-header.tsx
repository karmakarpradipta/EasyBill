import type { ReactNode } from "react";
import NextLink from "next/link";
import { Box, Heading, HStack, IconButton, Stack, Text } from "@chakra-ui/react";
import { ArrowLeft } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * Sticky top page header bar pinned inside `<main>` so dashboard titles,
 * back navigation, and primary actions stay fixed while inner content scrolls.
 */
export function PageHeader({
  title,
  subtitle,
  backHref,
  backLabel = "Back",
  actions,
}: {
  title?: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
}) {
  return (
    <Box
      position={{ base: "static", md: "sticky" }}
      top="0"
      zIndex="10"
      bg={{ _light: "white", _dark: "gray.950" }}
      borderBottomWidth="1px"
      borderColor="border"
      px={{ base: 4, md: 8 }}
      py={{ base: 3.5, md: 4.5 }}
    >
      <HStack justify="space-between" align="center" wrap="wrap" gap="3">
        <HStack gap="2" align="center" minW="0" flex="1">
          {backHref && (
            <Tooltip content={backLabel}>
              <IconButton
                asChild
                variant="ghost"
                size="md"
                flexShrink={0}
                aria-label={backLabel}
              >
                <NextLink href={backHref}>
                  <ArrowLeft size={20} />
                </NextLink>
              </IconButton>
            </Tooltip>
          )}
          {(title || subtitle) && (
            <Stack gap="0.5" minW="0">
              {title && (
                <Heading as="h1" size="2xl" lineHeight="1.25">
                  {title}
                </Heading>
              )}
              {subtitle && (
                <Text textStyle="sm" color="fg.muted">
                  {subtitle}
                </Text>
              )}
            </Stack>
          )}
        </HStack>

        {actions && (
          <HStack gap="2" wrap="wrap">
            {actions}
          </HStack>
        )}
      </HStack>
    </Box>
  );
}

/**
 * Standard dashboard page wrapper pairing a sticky full-bleed `PageHeader`
 * with a padded scrollable content body.
 */
export function PageShell({
  header,
  children,
  gap = "6",
  pb,
}: {
  header: ReactNode;
  children: ReactNode;
  gap?: string | number;
  pb?: string;
}) {
  return (
    <Box w="full">
      {header}
      <Stack
        gap={gap}
        px={{ base: 4, md: 8 }}
        pt={{ base: 4, md: 6 }}
        pb={pb ?? { base: 6, md: 8 }}
        w="full"
      >
        {children}
      </Stack>
    </Box>
  );
}
