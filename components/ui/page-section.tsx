"use client";

import { Box, Flex, Heading, HStack } from "@chakra-ui/react";
import { formatMessage } from "@/lib/i18n";
import { useLanguage } from "@/components/language-provider";
import { InfoTip } from "@/components/ui/toggle-tip";

/**
 * Two-column responsive section layout used across dashboard settings/profile pages.
 */
export function PageSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();

  return (
    <Flex
      direction={{ base: "column", lg: "row" }}
      gap={{ base: 4, lg: 12 }}
      align="flex-start"
    >
      <HStack gap="1.5" w={{ base: "full", lg: "xs" }} flexShrink={0}>
        <Heading as="h2" size="lg">
          {title}
        </Heading>
        {description && (
          <InfoTip
            showArrow
            buttonProps={{
              "aria-label": formatMessage(t.common.sectionInfoAria, { title }),
            }}
          >
            {description}
          </InfoTip>
        )}
      </HStack>
      <Box w="full" flex="1" maxW="lg">
        {children}
      </Box>
    </Flex>
  );
}
