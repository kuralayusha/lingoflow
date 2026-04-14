declare const __LINGOFLOW_APP_ORIGIN__: string;

const LOCAL_DEV_APP_ORIGIN = "http://localhost:3000";

function normalizeOrigin(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed.replace(/\/$/, "") : LOCAL_DEV_APP_ORIGIN;
}

export const DEFAULT_APP_ORIGIN = normalizeOrigin(__LINGOFLOW_APP_ORIGIN__);
