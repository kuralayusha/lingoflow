/** UA check for the settings / download UI, including iPad posing as desktop. */

export type SettingsDeviceBucket = "desktop" | "ios" | "android";

function isAppleTouchDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPod/i.test(ua)) return true;
  if (/iPad/i.test(ua)) return true;
  // iPadOS 13+: Safari bazen Macintosh raporlar
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) {
    return true;
  }
  return false;
}

function isAndroid(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

/**
 * Runs in the client browser (`window` required).
 */
export function detectSettingsDeviceBucket(): SettingsDeviceBucket {
  if (typeof navigator === "undefined") return "desktop";

  const uaData = (
    navigator as Navigator & { userAgentData?: { mobile?: boolean } }
  ).userAgentData;

  if (uaData && typeof uaData.mobile === "boolean") {
    if (!uaData.mobile && !isAppleTouchDevice()) {
      return "desktop";
    }
  }

  if (isAppleTouchDevice()) return "ios";
  if (isAndroid()) return "android";

  const ua = navigator.userAgent || "";
  if (/Mobile|mobile/i.test(ua) && !/Windows Phone/i.test(ua)) {
    return "android";
  }

  return "desktop";
}
