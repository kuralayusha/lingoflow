import * as esbuild from "esbuild";
import { copyFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const out = join(root, "public", "extension");

mkdirSync(out, { recursive: true });

await esbuild.build({
  entryPoints: [join(root, "src/extension/background.ts")],
  bundle: true,
  outfile: join(out, "background.js"),
  format: "esm",
  platform: "browser",
  target: "chrome114",
});

await esbuild.build({
  entryPoints: [join(root, "src/extension/content.ts")],
  bundle: true,
  outfile: join(out, "content.js"),
  format: "iife",
  platform: "browser",
  target: "chrome114",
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
});

copyFileSync(
  join(root, "src/extension/manifest.json"),
  join(out, "manifest.json"),
);
copyFileSync(
  join(root, "src/extension/sidepanel.html"),
  join(out, "sidepanel.html"),
);
copyFileSync(
  join(root, "src/extension/sidepanel.css"),
  join(out, "sidepanel.css"),
);

console.log("Uzantı derlendi:", out);
