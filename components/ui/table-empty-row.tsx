import { EmptyState, Table, VStack } from "@chakra-ui/react";
import { Inbox } from "lucide-react";

/**
 * Table row wrapping Chakra UI v3 `EmptyState` for consistent empty-state
 * presentation across all dashboard tables.
 */
export function TableEmptyRow({
  colSpan,
  message,
  description,
  icon,
  size = "md",
}: {
  colSpan: number;
  message: string;
  description?: string;
  icon?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <Table.Row>
      <Table.Cell colSpan={colSpan}>
        <EmptyState.Root size={size}>
          <EmptyState.Content>
            <EmptyState.Indicator>
              {icon ?? <Inbox />}
            </EmptyState.Indicator>
            <VStack textAlign="center" gap="1">
              <EmptyState.Title>{message}</EmptyState.Title>
              {description && (
                <EmptyState.Description>{description}</EmptyState.Description>
              )}
            </VStack>
          </EmptyState.Content>
        </EmptyState.Root>
      </Table.Cell>
    </Table.Row>
  );
}
