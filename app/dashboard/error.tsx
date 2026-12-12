"use client";

import { RouteErrorFallback } from "@/components/ui/route-error-fallback";

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteErrorFallback
      error={error}
      retry={retry}
      title="Unable to load dashboard"
      description="Could not load this dashboard view due to a temporary server or database connection issue."
    />
  );
}
