/**
 * libraryPage / trainingPage / communityPage anahtarlarını tüm locale dosyalarına
 * "common" öncesinde ekler (veya günceller).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataPath = path.join(__dirname, "page-i18n-data.json");
const localesDir = path.join(__dirname, "../src/lib/i18n/locales");

const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));

function mergeLocale(j, block) {
  const ordered = {};
  for (const [k, v] of Object.entries(j)) {
    if (k === "libraryPage" || k === "trainingPage" || k === "communityPage") {
      continue;
    }
    if (k === "common") {
      ordered.libraryPage = block.libraryPage;
      ordered.trainingPage = block.trainingPage;
      ordered.communityPage = block.communityPage;
    }
    ordered[k] = v;
  }
  return ordered;
}

for (const [code, block] of Object.entries(data)) {
  const fp = path.join(localesDir, `${code}.json`);
  if (!fs.existsSync(fp)) {
    console.warn("Atlanıyor (dosya yok):", code);
    continue;
  }
  const j = JSON.parse(fs.readFileSync(fp, "utf8"));
  const out = mergeLocale(j, block);
  fs.writeFileSync(fp, JSON.stringify(out, null, 2) + "\n", "utf8");
  console.log("OK:", code);
}
