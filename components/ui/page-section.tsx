import { Box, Flex, Heading, HStack } from "@chakra-ui/react";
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
          <InfoTip showArrow buttonProps={{ "aria-label": `${title} info` }}>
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
