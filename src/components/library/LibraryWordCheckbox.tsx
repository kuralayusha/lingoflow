"use client";

import type { MouseEvent } from "react";

type Props = {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  /** Shift+aralık seçimi için: içeride input onClick’te çağrılır (preventDefault olabilir). */
  onInputClick?: (e: MouseEvent<HTMLInputElement>) => void;
  ariaLabel: string;
  className?: string;
};

/** Özel görünümlü erişilebilir checkbox (kart seçimi). */
export function LibraryWordCheckbox({
  checked,
  onCheckedChange,
  onInputClick,
  ariaLabel,
  className = "",
}: Props) {
  return (
    <label
      className={`relative inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border transition-colors focus-within:ring-2 focus-within:ring-secondary/50 focus-within:ring-offset-2 focus-within:ring-offset-[#0b1326] ${checked ? "border-secondary bg-secondary/15" : "border-outline-variant/40 bg-surface-container-low hover:border-outline-variant/70"} ${className}`}
    >
      <input
        type="checkbox"
        className="peer absolute h-0 w-0 opacity-0"
        checked={checked}
        onClick={(e) => onInputClick?.(e)}
        onChange={(e) => onCheckedChange(e.target.checked)}
        aria-label={ariaLabel}
      />
      <svg
        className={`pointer-events-none h-3.5 w-3.5 text-secondary transition-opacity ${checked ? "opacity-100" : "opacity-0"}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </label>
  );
}
