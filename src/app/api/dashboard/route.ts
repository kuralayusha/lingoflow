import { withApiAccessLog } from "@/lib/api-access-log";
import { getCorsHeaders } from "@/lib/cors";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  isRecoverableTranslateTableError,
} from "@/lib/settings-service";
import {
  calculateConsecutiveDayStreakFromCalendarDates,
  getCalendarDatesEndingToday,
  getCalendarTodayIso,
  instantToCalendarDate,
  isValidIanaTimeZone,
} from "@/lib/user-calendar";
import { resolveRequestAuth } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

async function handleDashboardOptions(request: Request) {
  return new NextResponse(null, { status: 204, headers: getCorsHeaders(request) });
}

type TrackedWordRow = {
  id: string;
  word_analysis_id: string;
  status: "learning" | "mastered";
  mastery_score: number;
  created_at: string;
  last_reviewed_at: string | null;
};

type WordAnalysisRow = {
  id: string;
  term: string;
};

function calculateStreakDays(rows: TrackedWordRow[], timeZone: string): number {
  const activeDays = new Set<string>();
  for (const row of rows) {
    activeDays.add(instantToCalendarDate(row.created_at, timeZone));
    if (row.last_reviewed_at) {
      activeDays.add(instantToCalendarDate(row.last_reviewed_at, timeZone));
    }
  }
  return calculateConsecutiveDayStreakFromCalendarDates(activeDays, timeZone);
}

/** Last 7 days: per-day count of words added to the library (tracked row created_at only). */
function calculateLast7DaysLibraryAdditions(rows: TrackedWordRow[], timeZone: string) {
  const dayKeys = getCalendarDatesEndingToday(timeZone, 7);

  const counts = new Map<string, number>();
  for (const key of dayKeys) counts.set(key, 0);

  for (const row of rows) {
    const created = instantToCalendarDate(row.created_at, timeZone);
    if (counts.has(created)) {
      counts.set(created, (counts.get(created) ?? 0) + 1);
    }
  }

  return dayKeys.map((key) => {
    return {
      isoDate: key,
      value: counts.get(key) ?? 0,
    };
  });
}

async function handleDashboardGet(request: Request) {
  const cors = getCorsHeaders(request);
  const headerTz = request.headers.get("x-user-timezone")?.trim() ?? "";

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
        { status: 503, headers: cors },
      );
    }
    throw e;
  }

  const { supabase, user } = auth;

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Oturum gerekli. Lütfen giriş yapın." },
      { status: 401, headers: cors },
    );
  }

  const [trackedRes, profileRes, statsRes] = await Promise.all([
    supabase
      .from("translate_user_tracked_words")
      .select(
        "id, word_analysis_id, status, mastery_score, created_at, last_reviewed_at",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    fetchTranslateProfileRow(supabase, user.id),
    fetchTranslateProfileStatsWithEnsure(supabase, user.id),
  ]);

  const { data: trackedRowsData, error: trackedError } = trackedRes;
  const { data: profileData } = profileRes;
  const { data: statsData, error: statsErr } = statsRes;

  if (trackedError) {
    // log.error("dashboard_tracked_words_read_fail", trackedError);
    return NextResponse.json(
      { ok: false, error: "Dashboard verileri okunamadı." },
      { status: 500, headers: cors },
    );
  }

  if (statsErr && !isRecoverableTranslateTableError(statsErr)) {
    // log.error("dashboard_tracked_stats_read_fail", statsErr);
    return NextResponse.json(
      { ok: false, error: "Dashboard verileri okunamadı." },
      { status: 500, headers: cors },
    );
  }

  const trackedRows = (trackedRowsData ?? []) as TrackedWordRow[];
  const timeZone =
    headerTz && isValidIanaTimeZone(headerTz)
      ? headerTz
      : profileData?.timezone && isValidIanaTimeZone(profileData.timezone)
        ? profileData.timezone
        : "UTC";
  const calendarToday = getCalendarTodayIso(timeZone);

  const trackedWordIds = [...new Set(trackedRows.map((row) => row.word_analysis_id))];

  let termsById = new Map<string, string>();
  if (trackedWordIds.length > 0) {
    const { data: analysisRows, error: analysisError } = await supabase
      .from("translate_word_analyses")
      .select("id, term")
      .in("id", trackedWordIds);

    if (!analysisError && analysisRows) {
      termsById = new Map(
        (analysisRows as WordAnalysisRow[]).map((row) => [row.id, row.term]),
      );
    } else if (analysisError) {
      // log.warn("dashboard_word_analyses_read_warn", {
      //   message: analysisError.message,
      // });
    }
  }

  const totalTrackedWords = trackedRows.length;
  const masteredWords = trackedRows.filter((row) => row.status === "mastered").length;

  let rankPoint = 0;
  let volumeMetric = totalTrackedWords;
  let averageMastery =
    totalTrackedWords === 0
      ? 0
      : Math.round(
          trackedRows.reduce((sum, row) => sum + Number(row.mastery_score ?? 0), 0) /
            totalTrackedWords,
        );

  if (statsData && !statsErr) {
    rankPoint = statsData.rank_point;
    volumeMetric = statsData.tracked_words_count;
    averageMastery =
      statsData.tracked_words_count === 0
        ? 0
        : Math.round(
            Number(statsData.mastery_sum) / statsData.tracked_words_count,
          );
  }

  const streakDays = calculateStreakDays(trackedRows, timeZone);
  const weeklyActivity = calculateLast7DaysLibraryAdditions(trackedRows, timeZone);

  const recent = trackedRows.slice(0, 5).map((row) => {
    const term = termsById.get(row.word_analysis_id) ?? "";
    const rowDay = instantToCalendarDate(
      row.last_reviewed_at ?? row.created_at,
      timeZone,
    );
    return {
      id: row.id,
      type:
        row.status === "mastered"
          ? ("mastered" as const)
          : row.last_reviewed_at
            ? ("reviewed" as const)
            : ("added" as const),
      term,
      occurredAt: rowDay,
    };
  });

  // log.info("dashboard_get_ok", {
  //   trackedWords: totalTrackedWords,
  //   masteredWords,
  //   streakDays,
  //   ms: Math.round(performance.now() - started),
  // });

  return NextResponse.json(
    {
      ok: true,
      data: {
        welcomeName:
          profileData?.name?.trim() ||
          user.email?.split("@")[0]?.trim() ||
          "Kullanıcı",
        calendarToday,
        metrics: {
          volume: volumeMetric,
          masteredWords,
          averageMastery,
          streakDays,
          rankPoint,
        },
        weeklyActivity,
        recent,
      },
    },
    { headers: cors },
  );
}

export const OPTIONS = withApiAccessLog("/api/dashboard", handleDashboardOptions);
export const GET = withApiAccessLog("/api/dashboard", handleDashboardGet);
