import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

type ProtectedPageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  /** Varsayılan: üst boşluk için mb-10 (panel / ayarlar ile aynı ritim) */
  marginBottomClass?: string;
};

/**
 * Korumalı alan sayfalarında tutarlı ana başlık + kısa açıklama bloğu.
 */
export function ProtectedPageHeader({
  title,
  description,
  actions,
  className,
  marginBottomClass = "mb-10",
}: ProtectedPageHeaderProps) {
  const hasActions = actions != null;

  return (
    <header
      className={cn(
        "relative z-10",
        marginBottomClass,
        hasActions && "flex flex-wrap items-end justify-between gap-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="font-headline text-on-surface mb-2 text-4xl font-black tracking-tight">
          {title}
        </h1>
        {description != null && description !== "" ? (
          <p className="font-body text-on-surface-variant max-w-2xl text-base leading-relaxed">
            {description}
          </p>
        ) : null}
      </div>
      {hasActions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
