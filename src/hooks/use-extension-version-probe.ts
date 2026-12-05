"use client";

import { compareSemver } from "@/lib/extension-semver";
import { EXTENSION_PACKAGE_VERSION } from "@/lib/extension-version";
import { useEffect, useState } from "react";

const ATTR = "data-lf-extension-version";

/**
 * The content script writes the installed extension version on `document.documentElement`;
 * the web app reads it and compares it with the packaged version on the server.
 */
export function useExtensionVersionProbe(): {
  installed: string | null;
  latest: string;
  outdated: boolean;
} {
  const latest = EXTENSION_PACKAGE_VERSION;
  const [installed, setInstalled] = useState<string | null>(null);

  useEffect(() => {
    const read = (): string | null => {
      const v = document.documentElement.getAttribute(ATTR);
      return v && v.trim() ? v.trim() : null;
    };
    const first = read();
    if (first) {
      setInstalled(first);
      return;
    }
    let ticks = 0;
    const id = window.setInterval(() => {
      const v = read();
      if (v) {
        setInstalled(v);
        window.clearInterval(id);
      }
      ticks += 1;
      if (ticks >= 50) window.clearInterval(id);
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  const outdated =
    installed !== null && compareSemver(installed, latest) < 0;

  return { installed, latest, outdated };
}
