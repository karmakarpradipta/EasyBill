"use client";

import { useLanguage } from "@/components/language-provider";
import { RouteErrorFallback } from "@/components/ui/route-error-fallback";

export default function AppError({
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
      title={t.common.appErrorTitle}
      description={t.common.appErrorDesc}
      fullScreen
    />
  );
}
