#!/usr/bin/env node
/**
 * Dil karışımı (source_lang_mix / target_lang_mix / global_target_lang_mix) yeniden hesaplar.
 * Not: supabase/migrations/014_translate_profile_lang_mixes.sql içindeki DO bloğu migration sırasında
 * aynı işi bir kez yapar. Bu script operasyonel yeniden hesaplama içindir.
 *
 * Kullanım:
 *   SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_URL=... node scripts/backfill-profile-lang-mixes.mjs
 *
 * veya psql ile:
 *   SELECT refresh_translate_profile_lang_mixes(user_id) FROM translate_profile_stats;
 *   SELECT refresh_global_target_lang_mix();
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli.");
  process.exit(1);
}

const admin = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: rows, error: listErr } = await admin
  .from("translate_profile_stats")
  .select("user_id");

if (listErr) {
  console.error(listErr);
  process.exit(1);
}

let n = 0;
for (const r of rows ?? []) {
  const uid = r.user_id;
  const { error } = await admin.rpc("refresh_translate_profile_lang_mixes", {
    p_user_id: uid,
  });
  if (error) {
    console.error("user", uid, error.message);
    continue;
  }
  n += 1;
}

const { error: gErr } = await admin.rpc("refresh_global_target_lang_mix", {});
if (gErr) {
  console.error("global mix", gErr.message);
  process.exit(1);
}

console.log(`Tamam: ${n} kullanıcı + global hedef dil karışımı.`);
