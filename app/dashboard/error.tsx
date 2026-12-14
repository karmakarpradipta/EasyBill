"use client";

import { useLanguage } from "@/components/language-provider";
import { RouteErrorFallback } from "@/components/ui/route-error-fallback";

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useLanguage();

  return (
    <RouteErrorFallback
      error={error}
      retry={retry}
      title={t.common.dashboardErrorTitle}
      description={t.common.dashboardErrorDesc}
    />
  );
}
