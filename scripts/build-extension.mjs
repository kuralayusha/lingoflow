import * as esbuild from "esbuild";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const out = join(root, "public", "extension");
const envPath = join(root, ".env");
const envLocalPath = join(root, ".env.local");

if (existsSync(envPath)) loadEnvFile(envPath);
if (existsSync(envLocalPath)) loadEnvFile(envLocalPath);

/** `npm run build:extension-zip` → gömülü varsayılan origin için prod URL kullan */
const embedProd = process.argv.includes("--embed-prod");

function normalizeOrigin(value) {
  return (value ?? "").trim().replace(/\/$/, "");
}

let buildAppOrigin = "";
if (embedProd) {
  buildAppOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_PROD_APP_URL);
  if (!buildAppOrigin) {
    console.error(
      "NEXT_PUBLIC_PROD_APP_URL tanımlı değil; zip paketi için .env / .env.local içinde prod kök URL gerekli.",
    );
    process.exit(1);
  }
} else {
  buildAppOrigin = normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL);
}

const defaultAppOrigin = buildAppOrigin || "http://localhost:3000";
const define = {
  __LINGOFLOW_APP_ORIGIN__: JSON.stringify(defaultAppOrigin),
};

if (embedProd) {
  console.log("Gömülü origin:", defaultAppOrigin);
}

mkdirSync(out, { recursive: true });

await esbuild.build({
  entryPoints: [join(root, "src/extension/background.ts")],
  bundle: true,
  outfile: join(out, "background.js"),
  format: "esm",
  platform: "browser",
  target: "chrome114",
  define,
});

await esbuild.build({
  entryPoints: [join(root, "src/extension/content.ts")],
  bundle: true,
  outfile: join(out, "content.js"),
  format: "iife",
  platform: "browser",
  target: "chrome114",
  define,
  /** DevTools → Sources → content.js ilk satırda sürümü doğrula (Analyze metni bu dosyada yok) */
  banner: {
    js: `// LINGOFLOW_CONTENT_ICON_V2\n`,
  },
});

await esbuild.build({
  entryPoints: [join(root, "src/extension/sidepanel.ts")],
  bundle: true,
  outfile: join(out, "sidepanel.js"),
  format: "iife",
  platform: "browser",
  target: "chrome114",
  define,
});

const manifest = JSON.parse(
  readFileSync(join(root, "src/extension/manifest.json"), "utf8"),
);
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
copyFileSync(
  join(root, "src/extension/sidepanel.html"),
  join(out, "sidepanel.html"),
);
copyFileSync(
  join(root, "src/extension/sidepanel.css"),
  join(out, "sidepanel.css"),
);

console.log("Uzantı derlendi:", out);
