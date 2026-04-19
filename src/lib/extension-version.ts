import manifest from "@/extension/manifest.json";

/** Web ve API ile aynı paket — `src/extension/manifest.json` ile senkron. */
export const EXTENSION_PACKAGE_VERSION: string = manifest.version;
