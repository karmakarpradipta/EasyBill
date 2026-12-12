"use client";

import { RouteErrorFallback } from "@/components/ui/route-error-fallback";

export default function AppError({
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
      title="Unable to load page"
      description="Could not verify your session or reach the database. Please check your connection and try again."
      fullScreen
    />
  );
}
