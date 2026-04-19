"use client";

import {
  detectSettingsDeviceBucket,
  type SettingsDeviceBucket,
} from "@/lib/client-device";
import { useLayoutEffect, useState } from "react";

/** SSR ile ilk boya güvenli: mount sonrası gerçek cihaz. */
export function useSettingsDeviceBucket(): SettingsDeviceBucket {
  const [bucket, setBucket] = useState<SettingsDeviceBucket>("desktop");

  useLayoutEffect(() => {
    setBucket(detectSettingsDeviceBucket());
  }, []);

  return bucket;
}
