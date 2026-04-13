"use client";

import { useI18n } from "@/components/providers/I18nProvider";

export function I18nLoadingFallback() {
  const { t } = useI18n();
  return (
    <div className="text-on-surface-variant flex min-h-[40vh] items-center justify-center">
      {t("common.loading")}
    </div>
  );
}
