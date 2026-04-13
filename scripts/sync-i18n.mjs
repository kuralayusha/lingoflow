#!/usr/bin/env node
/**
 * Deep-merge missing keys from en.json into every locale file under src/lib/i18n/locales.
 * Existing translations are preserved; only missing paths get the English fallback.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const localesDir = join(__dirname, "../src/lib/i18n/locales");

function deepMergeMissing(target, source) {
  if (source === null || typeof source !== "object" || Array.isArray(source)) {
    return target !== undefined ? target : source;
  }
  const out = { ...(typeof target === "object" && target !== null && !Array.isArray(target) ? target : {}) };
  for (const key of Object.keys(source)) {
    if (!(key in out)) {
      out[key] = source[key];
    } else if (
      typeof source[key] === "object" &&
      source[key] !== null &&
      !Array.isArray(source[key])
    ) {
      out[key] = deepMergeMissing(out[key], source[key]);
    }
  }
  return out;
}

const enPath = join(localesDir, "en.json");
const en = JSON.parse(readFileSync(enPath, "utf8"));

const files = readdirSync(localesDir).filter((f) => f.endsWith(".json") && f !== "en.json");

for (const file of files) {
  const p = join(localesDir, file);
  const current = JSON.parse(readFileSync(p, "utf8"));
  const merged = deepMergeMissing(current, en);
  writeFileSync(p, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
}

console.log(`Synced ${files.length} locale files from en.json`);
