"use client";

import {
  detectSettingsDeviceBucket,
  type SettingsDeviceBucket,
} from "@/lib/client-device";
import { useLayoutEffect, useState } from "react";

/** Safe for SSR and first paint: the real device after mount. */
export function useSettingsDeviceBucket(): SettingsDeviceBucket {
  const [bucket, setBucket] = useState<SettingsDeviceBucket>("desktop");

  useLayoutEffect(() => {
    setBucket(detectSettingsDeviceBucket());
  }, []);

  return bucket;
}
