import { SimpleGrid, Skeleton, Stack } from "@chakra-ui/react";

/**
 * Lightweight route loading skeleton for list/table dashboard segments.
 */
export function ListRouteSkeleton() {
  return (
    <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
      <Skeleton h="10" w="48" />
      <Skeleton h="12" w="full" />
      <Skeleton h="96" w="full" />
    </Stack>
  );
}

/**
 * Lightweight route loading skeleton for form/detail dashboard segments.
 */
export function FormRouteSkeleton() {
  return (
    <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
      <Skeleton h="10" w="52" />
      <Skeleton h="32" w="full" />
      <Skeleton h="80" w="full" />
    </Stack>
  );
}

/**
 * Lightweight route loading skeleton for the overview KPI dashboard.
 */
export function OverviewRouteSkeleton() {
  return (
    <Stack gap="6" w="full" p={{ base: 4, md: 8 }}>
      <Skeleton h="10" w="64" />
      <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
        <Skeleton h="24" />
        <Skeleton h="24" />
        <Skeleton h="24" />
        <Skeleton h="24" />
      </SimpleGrid>
      <Skeleton h="64" w="full" />
    </Stack>
  );
}
