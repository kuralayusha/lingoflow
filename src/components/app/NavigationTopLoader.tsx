"use client";

import NextTopLoader from "nextjs-toploader";

/** App Router navigation bar aligned with `--lf-secondary` / Tailwind `secondary` */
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
