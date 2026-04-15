"use client";

import NextTopLoader from "nextjs-toploader";

/** `--lf-secondary` / Tailwind `secondary` ile hizalı App Router navigasyon çizgisi */
export function NavigationTopLoader() {
  return (
    <NextTopLoader
      color="#d2bbff"
      height={2}
      showSpinner={false}
      crawlSpeed={200}
      speed={200}
      zIndex={9999}
    />
  );
}
