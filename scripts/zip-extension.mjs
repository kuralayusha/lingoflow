import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const extDir = join(root, "public", "extension");
const publicDir = join(root, "public");
const zipPath = join(publicDir, "extension.zip");
const tmpZip = join(publicDir, "extension.zip.part");

if (!existsSync(join(extDir, "manifest.json"))) {
  console.error("Önce uzantıyı derleyin: npm run build:extension");
  process.exit(1);
}

mkdirSync(publicDir, { recursive: true });
rmSync(tmpZip, { force: true });

execFileSync(
  "zip",
  ["-r", tmpZip, ".", "-x", "*.DS_Store"],
  { cwd: extDir, stdio: "inherit" },
);

rmSync(zipPath, { force: true });
renameSync(tmpZip, zipPath);
console.log("ZIP oluşturuldu:", zipPath);
