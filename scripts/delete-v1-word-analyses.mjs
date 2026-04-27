#!/usr/bin/env node
/**
 * translate_word_analyses tablosundan v1 (eski şema) kayıtlarını siler.
 *
 * v1 tanımı:
 *   meaning_json içinde `grammarContract` yok VEYA `grammarSchemaVersion` = 1.
 *   Bu satırlar quiz için güvenilir POS bilgisi sağlamadığından silinir.
 *
 * CASCADE etkisi:
 *   translate_user_tracked_words FK ON DELETE CASCADE ile bağlı —
 *   v1 analizine bağlı kullanıcı takip satırları da silinir.
 *
 * Kullanım:
 *   # 1. Önce DRY RUN (varsayılan): ne silineceğini gösterir, silmez.
 *   SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_URL=... \
 *     node scripts/delete-v1-word-analyses.mjs
 *
 *   # 2. Gerçekten silmek için:
 *   ... node scripts/delete-v1-word-analyses.mjs --confirm
 *
 * Seçimler:
 *   --batch=N          Silme batch boyutu (default 200)
 *   --source-lang=en   Sadece belirli kaynak dildekileri sil
 *   --include-v2-missing-pos
 *                      grammarContract var ama universalPos yoksa v1 say
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli.");
  process.exit(1);
}

const args = process.argv.slice(2);
const confirm = args.includes("--confirm");
const includeMissingPos = args.includes("--include-v2-missing-pos");
const batchArg = args.find((a) => a.startsWith("--batch="));
const batchSize = batchArg ? Math.max(1, parseInt(batchArg.split("=")[1], 10)) : 200;
const sourceLangArg = args.find((a) => a.startsWith("--source-lang="));
const sourceLang = sourceLangArg ? sourceLangArg.split("=")[1].trim() : null;

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isV1Row(row) {
  const mj = row.meaning_json;
  if (!mj || typeof mj !== "object") return true;

  const version = mj.grammarSchemaVersion;
  if (version === 1) return true;

  const gc = mj.grammarContract;
  if (!gc || typeof gc !== "object") return true;

  if (includeMissingPos) {
    const pos = gc.universalPos;
    if (typeof pos !== "string" || !pos.trim()) return true;
  }

  return false;
}

async function* paginate(pageSize = 500) {
  let from = 0;
  while (true) {
    let query = admin
      .from("translate_word_analyses")
      .select("id, term, source_lang, target_lang, meaning_json, version")
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);

    if (sourceLang) query = query.eq("source_lang", sourceLang);

    const { data, error } = await query;
    if (error) throw error;
    if (!data || data.length === 0) return;
    yield data;
    if (data.length < pageSize) return;
    from += pageSize;
  }
}

console.log("═".repeat(72));
console.log(`  V1 WORD ANALYSES CLEANUP  ${confirm ? "🗑️  LIVE DELETE" : "👀 DRY RUN"}`);
console.log("═".repeat(72));
console.log(`  source_lang filter:       ${sourceLang ?? "(all)"}`);
console.log(`  include v2-missing-pos:   ${includeMissingPos ? "yes" : "no"}`);
console.log(`  batch size:               ${batchSize}`);
console.log("─".repeat(72));

const v1Ids = [];
const perLang = new Map();
let scanned = 0;

for await (const page of paginate(500)) {
  scanned += page.length;
  for (const row of page) {
    if (!isV1Row(row)) continue;
    v1Ids.push(row.id);
    const key = `${row.source_lang}→${row.target_lang}`;
    perLang.set(key, (perLang.get(key) ?? 0) + 1);
  }
}

console.log(`  Scanned:                  ${scanned} rows`);
console.log(`  V1 rows found:            ${v1Ids.length}`);
console.log("─".repeat(72));
console.log("  Breakdown by language pair:");
for (const [pair, n] of [...perLang.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`    ${pair.padEnd(12)}  ${n}`);
}
console.log("─".repeat(72));

if (v1Ids.length === 0) {
  console.log("  Nothing to delete. Exiting.");
  process.exit(0);
}

const { count: trackedCount, error: trackedErr } = await admin
  .from("translate_user_tracked_words")
  .select("id", { count: "exact", head: true })
  .in("word_analysis_id", v1Ids.slice(0, 1000));

if (trackedErr) {
  console.warn("  tracked_words count failed:", trackedErr.message);
} else {
  const suffix = v1Ids.length > 1000 ? " (first 1000 IDs only)" : "";
  console.log(`  Affected tracked_words:   ${trackedCount ?? 0}${suffix}`);
  console.log("  ⚠️  These rows will be deleted via ON DELETE CASCADE.");
}
console.log("─".repeat(72));

if (!confirm) {
  console.log("  DRY RUN complete. Re-run with --confirm to actually delete.");
  process.exit(0);
}

console.log(`  Deleting ${v1Ids.length} rows in batches of ${batchSize}…`);

let deleted = 0;
for (let i = 0; i < v1Ids.length; i += batchSize) {
  const chunk = v1Ids.slice(i, i + batchSize);
  const { error: delErr } = await admin
    .from("translate_word_analyses")
    .delete()
    .in("id", chunk);

  if (delErr) {
    console.error(`  ❌ batch ${i / batchSize + 1} failed:`, delErr.message);
    process.exit(1);
  }
  deleted += chunk.length;
  process.stdout.write(`\r  Progress: ${deleted} / ${v1Ids.length}`);
}

console.log(`\n  ✅ Done. Deleted ${deleted} v1 rows.`);
console.log("═".repeat(72));
