import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import { DEFAULT_EXTENSION_UI } from "@/lib/extension-ui";
import { getExtensionUiStrings } from "@/lib/extension-ui-service";
import { isAllowedLanguage } from "@/lib/languages";
import {
  defaultNameFromEmail,
  ensureTranslateProfileForUser,
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  getTargetLanguage,
  isMissingTranslateTableError,
  isRecoverableTranslateTableError,
  upsertTranslateProfileRow,
} from "@/lib/settings-service";
import { isValidIanaTimeZone } from "@/lib/user-calendar";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

const NAME_MAX = 80;

async function handleSettingsOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

async function resolveExtensionUi(locale: string) {
  let extensionUi = { ...DEFAULT_EXTENSION_UI };
  try {
    extensionUi = await getExtensionUiStrings(locale);
  } catch {
    // log.warn("settings_extension_ui_fallback", {
    //   locale,
    //   message: e instanceof Error ? e.message : String(e),
    // });
  }
  return extensionUi;
}

async function handleSettingsGet(request: Request) {
  try {
    let auth:
      | Awaited<ReturnType<typeof resolveRequestAuth>>
      | null = null;
    try {
      auth = await resolveRequestAuth(request);
    } catch (e) {
      if (!isSupabaseEnvError(e)) throw e;
    }

    if (auth) {
      const { supabase, user } = auth;

      if (user) {
        const { data: initialProfile, error: profileErr } =
          await fetchTranslateProfileRow(supabase, user.id);

        if (profileErr) {
          if (isRecoverableTranslateTableError(profileErr)) {
            // log.warn("settings_profile_unavailable_degraded", {
            //   message: profileErr.message,
            // });
            const resolved = "en";
            const extensionUi = await resolveExtensionUi(resolved);
            // log.info("settings_get_ok", {
            //   authenticated: true,
            //   degraded: true,
            //   targetLanguage: resolved,
            //   ms: Math.round(performance.now() - started),
            // });
            return NextResponse.json(
              {
                ok: true,
                authenticated: true,
                targetLanguage: resolved,
                sourceLanguage: null,
                autoAddToLibrary: true,
                email: user.email ?? "",
                name: "",
                timezone: "UTC",
                rankPoint: 0,
                extensionUi,
                profileSyncFailed: true,
              },
              { headers: getCorsHeaders(request) },
            );
          }
          throw profileErr;
        }

        let profile = initialProfile;

        if (!profile) {
          const ensured = await ensureTranslateProfileForUser(supabase, user);
          if (ensured.error) {
            if (isRecoverableTranslateTableError(ensured.error)) {
              // log.warn("settings_profile_ensure_failed_degraded", {
              //   message: ensured.error.message,
              // });
              const resolved = "en";
              const extensionUi = await resolveExtensionUi(resolved);
              return NextResponse.json(
                {
                  ok: true,
                  authenticated: true,
                  targetLanguage: resolved,
                  sourceLanguage: null,
                  autoAddToLibrary: true,
                  email: user.email ?? "",
                  name: "",
                  timezone: "UTC",
                  rankPoint: 0,
                  extensionUi,
                  profileSyncFailed: true,
                },
                { headers: getCorsHeaders(request) },
              );
            }
            throw ensured.error;
          }
          const again = await fetchTranslateProfileRow(supabase, user.id);
          if (again.error) {
            if (isRecoverableTranslateTableError(again.error)) {
              // log.warn("settings_profile_refetch_failed_degraded", {
              //   message: again.error.message,
              // });
              const resolved = "en";
              const extensionUi = await resolveExtensionUi(resolved);
              return NextResponse.json(
                {
                  ok: true,
                  authenticated: true,
                  targetLanguage: resolved,
                  sourceLanguage: null,
                  autoAddToLibrary: true,
                  email: user.email ?? "",
                  name: "",
                  timezone: "UTC",
                  rankPoint: 0,
                  extensionUi,
                  profileSyncFailed: true,
                },
                { headers: getCorsHeaders(request) },
              );
            }
            throw again.error;
          }
          profile = again.data;
        }

        if (profile) {
          const resolved = profile.preferred_language || "en";
          const extensionUi = await resolveExtensionUi(resolved);

          const { data: stats, error: statsErr } =
            await fetchTranslateProfileStatsWithEnsure(supabase, user.id);
          let rankPoint = 0;
          if (statsErr) {
            if (isRecoverableTranslateTableError(statsErr)) {
              // log.warn("settings_stats_unavailable_degraded", {
              //   message: statsErr.message,
              // });
            } else {
              throw statsErr;
            }
          } else {
            rankPoint = stats?.rank_point ?? 0;
          }

          // log.info("settings_get_ok", {
          //   authenticated: true,
          //   targetLanguage: resolved,
          //   ms: Math.round(performance.now() - started),
          // });
          return NextResponse.json(
            {
              ok: true,
              authenticated: true,
              targetLanguage: resolved,
              sourceLanguage: profile.source_language ?? null,
              autoAddToLibrary: profile.auto_add_to_library !== false,
              email: profile.email,
              name: profile.name,
              timezone: profile.timezone ?? "UTC",
              rankPoint,
              extensionUi,
            },
            { headers: getCorsHeaders(request) },
          );
        }
      }
    }

    let targetLanguage = "en";
    try {
      targetLanguage = (await getTargetLanguage()) ?? "en";
    } catch {
      // log.warn("settings_app_settings_unavailable", {
      //   message: e instanceof Error ? e.message : String(e),
      // });
    }
    const extensionUi = await resolveExtensionUi(targetLanguage);
    // log.info("settings_get_ok", {
    //   authenticated: false,
    //   targetLanguage,
    //   ms: Math.round(performance.now() - started),
    // });
    return NextResponse.json(
      {
        ok: true,
        authenticated: false,
        targetLanguage,
        extensionUi,
      },
      { headers: getCorsHeaders(request) },
    );
  } catch (e) {
    // log.error("settings_get_fail", e);
    const error = isMissingTranslateTableError(e)
      ? "translate_profiles, translate_profile_stats veya app_settings tablosu eksik; supabase/migrations SQL dosyalarını uygulayın."
      : "Ayarlar yüklenemedi.";
    return NextResponse.json(
      { ok: false, error },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }
}

function readPatchBody(body: unknown): {
  preferred_language?: string;
  name?: string;
  timezone?: string;
  source_language?: string | null;
  auto_add_to_library?: boolean;
} | null {
  if (typeof body !== "object" || body === null) return null;
  const o = body as Record<string, unknown>;
  const out: {
    preferred_language?: string;
    name?: string;
    timezone?: string;
    source_language?: string | null;
    auto_add_to_library?: boolean;
  } = {};
  const langRaw =
    (typeof o.preferred_language === "string" && o.preferred_language.trim()) ||
    (typeof o.targetLanguage === "string" && o.targetLanguage.trim()) ||
    "";
  if (langRaw) out.preferred_language = langRaw;
  if (typeof o.name === "string") {
    out.name = o.name.trim().slice(0, NAME_MAX);
  }
  if (typeof o.timezone === "string" && o.timezone.trim() !== "") {
    out.timezone = o.timezone.trim();
  }
  if ("source_language" in o || "sourceLanguage" in o) {
    const raw = "source_language" in o ? o.source_language : o.sourceLanguage;
    if (raw === null) {
      out.source_language = null;
    } else if (typeof raw === "string") {
      const t = raw.trim();
      out.source_language = t === "" ? null : t;
    }
  }
  if ("auto_add_to_library" in o && typeof o.auto_add_to_library === "boolean") {
    out.auto_add_to_library = o.auto_add_to_library;
  } else if ("autoAddToLibrary" in o && typeof o.autoAddToLibrary === "boolean") {
    out.auto_add_to_library = o.autoAddToLibrary;
  }
  if (Object.keys(out).length === 0) return null;
  return out;
}

async function handleSettingsPatch(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    // log.warn("settings_patch_invalid_json");
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON gövdesi." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  const parsed = readPatchBody(body);
  if (!parsed) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Gövde en az bir alan içermelidir: preferred_language, name, timezone, source_language veya auto_add_to_library.",
      },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (
    parsed.preferred_language !== undefined &&
    !isAllowedLanguage(parsed.preferred_language)
  ) {
    // log.warn("settings_patch_invalid_language", {
    //   targetLanguagePreview: parsed.preferred_language.slice(0, 16),
    // });
    return NextResponse.json(
      { ok: false, error: "Geçersiz dil kodu." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (
    parsed.source_language !== undefined &&
    parsed.source_language !== null &&
    !isAllowedLanguage(parsed.source_language)
  ) {
    // log.warn("settings_patch_invalid_source_language", {
    //   sourceLanguagePreview: parsed.source_language.slice(0, 16),
    // });
    return NextResponse.json(
      { ok: false, error: "Geçersiz kaynak dil kodu." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  if (parsed.timezone !== undefined && !isValidIanaTimeZone(parsed.timezone)) {
    return NextResponse.json(
      { ok: false, error: "Geçersiz saat dilimi (IANA gerekli, örn. Europe/Berlin)." },
      { status: 400, headers: getCorsHeaders(request) },
    );
  }

  let auth: Awaited<ReturnType<typeof resolveRequestAuth>>;
  try {
    auth = await resolveRequestAuth(request);
  } catch (e) {
    if (isSupabaseEnvError(e)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Supabase yapılandırması eksik. NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY gerekli.",
        },
        { status: 503, headers: getCorsHeaders(request) },
      );
    }
    throw e;
  }

  const { supabase, user } = auth;

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Oturum gerekli. Lütfen giriş yapın." },
      { status: 401, headers: getCorsHeaders(request) },
    );
  }

  const email = user.email ?? "";

  let profileRow = (await fetchTranslateProfileRow(supabase, user.id)).data;
  if (!profileRow) {
    const ensured = await ensureTranslateProfileForUser(supabase, user);
    if (ensured.error) {
      // log.error("settings_patch_ensure_profile_fail", ensured.error);
      return NextResponse.json(
        { ok: false, error: "Profil oluşturulamadı." },
        { status: 500, headers: getCorsHeaders(request) },
      );
    }
    profileRow = (await fetchTranslateProfileRow(supabase, user.id)).data;
  }
  if (!profileRow) {
    return NextResponse.json(
      { ok: false, error: "Profil bulunamadı." },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }

  const preferred_language =
    parsed.preferred_language ?? profileRow.preferred_language ?? "en";

  let nameStored: string;
  if (parsed.name !== undefined) {
    nameStored =
      parsed.name.trim() !== ""
        ? parsed.name.trim().slice(0, NAME_MAX)
        : defaultNameFromEmail(email);
  } else {
    nameStored =
      profileRow.name.trim() !== "" ? profileRow.name : defaultNameFromEmail(email);
  }

  let timezone = profileRow.timezone ?? "UTC";
  if (parsed.timezone !== undefined) {
    timezone = parsed.timezone;
  }

  let source_language = profileRow.source_language ?? null;
  if (parsed.source_language !== undefined) {
    source_language = parsed.source_language;
  }

  let auto_add_to_library = profileRow.auto_add_to_library !== false;
  if (parsed.auto_add_to_library !== undefined) {
    auto_add_to_library = parsed.auto_add_to_library;
  }

  try {
    const { error } = await upsertTranslateProfileRow(supabase, {
      id: user.id,
      email,
      preferred_language,
      name: nameStored,
      timezone,
      source_language,
      auto_add_to_library,
    });
    if (error) throw error;

    // log.info("settings_patch_ok", {
    //   targetLanguage: preferred_language,
    //   timezone,
    //   ms: Math.round(performance.now() - started),
    // });
    return NextResponse.json({ ok: true }, { headers: getCorsHeaders(request) });
  } catch (e) {
    // log.error("settings_patch_fail", e);
    const msg = isMissingTranslateTableError(e)
      ? "translate_profiles veya translate_profile_stats tablosu eksik; migration SQL dosyalarını Supabase’te çalıştırın."
      : "Kayıt başarısız.";
    return NextResponse.json(
      { ok: false, error: msg },
      { status: 500, headers: getCorsHeaders(request) },
    );
  }
}

export const OPTIONS = withApiAccessLog("/api/settings", handleSettingsOptions);
export const GET = withApiAccessLog("/api/settings", handleSettingsGet);
export const PATCH = withApiAccessLog("/api/settings", handleSettingsPatch);
