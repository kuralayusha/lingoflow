import { createRequestLogger, getOrCreateRequestId } from "@/lib/logger";
import {
  fetchTranslateProfileRow,
  fetchTranslateProfileStatsWithEnsure,
  isRecoverableTranslateTableError,
} from "@/lib/settings-service";
import { createServerClient } from "@/lib/supabase/server";
import { isSupabaseEnvError } from "@/lib/supabase/route-handler";
import { NextResponse } from "next/server";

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

function toIsoDateUTC(value: string): string {
  return new Date(value).toISOString().slice(0, 10);
}

function dateFromIsoUTC(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
}

function formatRelativeDay(isoDate: string): string {
  const todayIso = toIsoDateUTC(new Date().toISOString());
  if (isoDate === todayIso) return "Bugün";

  const today = dateFromIsoUTC(todayIso);
  const target = dateFromIsoUTC(isoDate);
  const diffMs = today.getTime() - target.getTime();
  const diffDays = Math.max(1, Math.round(diffMs / 86_400_000));
  if (diffDays === 1) return "Dün";
  return `${diffDays} gün önce`;
}

function calculateStreakDays(rows: TrackedWordRow[]): number {
  const activeDays = new Set<string>();
  for (const row of rows) {
    activeDays.add(toIsoDateUTC(row.created_at));
    if (row.last_reviewed_at) activeDays.add(toIsoDateUTC(row.last_reviewed_at));
  }

  const base = new Date();
  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    const day = new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() - i),
    );
    const key = day.toISOString().slice(0, 10);
    if (!activeDays.has(key)) break;
    streak += 1;
  }
  return streak;
}

function calculateLast7DaysActivity(rows: TrackedWordRow[]) {
  const dayLabels = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
  const today = new Date();
  const dayKeys: string[] = [];

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i),
    );
    dayKeys.push(d.toISOString().slice(0, 10));
  }

  const counts = new Map<string, number>();
  for (const key of dayKeys) counts.set(key, 0);

  for (const row of rows) {
    const created = toIsoDateUTC(row.created_at);
    if (counts.has(created)) {
      counts.set(created, (counts.get(created) ?? 0) + 1);
    }

    if (row.last_reviewed_at) {
      const reviewed = toIsoDateUTC(row.last_reviewed_at);
      if (counts.has(reviewed)) {
        counts.set(reviewed, (counts.get(reviewed) ?? 0) + 1);
      }
    }
  }

  return dayKeys.map((key) => {
    const d = dateFromIsoUTC(key);
    return {
      label: dayLabels[(d.getUTCDay() + 6) % 7],
      value: counts.get(key) ?? 0,
    };
  });
}

function resolveRank(rankPoint: number) {
  if (rankPoint >= 2000) {
    return { title: "Dil Ustası", subtitle: "Master Linguist" };
  }
  if (rankPoint >= 1000) {
    return { title: "Dil Gezgini", subtitle: "Language Voyager" };
  }
  if (rankPoint >= 300) {
    return { title: "Kelime Avcısı", subtitle: "Word Hunter" };
  }
  return { title: "Yeni Başlayan", subtitle: "Fresh Learner" };
}

export async function GET(request: Request) {
  const requestId = getOrCreateRequestId(request);
  const log = createRequestLogger(requestId);
  const started = performance.now();

  let supabase: Awaited<ReturnType<typeof createServerClient>>;
  try {
    supabase = await createServerClient();
  } catch (e) {
    if (isSupabaseEnvError(e)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Supabase yapılandırması eksik. NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY gerekli.",
        },
        { status: 503 },
      );
    }
    throw e;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Oturum gerekli. Lütfen giriş yapın." },
      { status: 401 },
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
    log.error("dashboard_tracked_words_read_fail", trackedError);
    return NextResponse.json(
      { ok: false, error: "Dashboard verileri okunamadı." },
      { status: 500 },
    );
  }

  if (statsErr && !isRecoverableTranslateTableError(statsErr)) {
    log.error("dashboard_tracked_stats_read_fail", statsErr);
    return NextResponse.json(
      { ok: false, error: "Dashboard verileri okunamadı." },
      { status: 500 },
    );
  }

  const trackedRows = (trackedRowsData ?? []) as TrackedWordRow[];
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
      log.warn("dashboard_word_analyses_read_warn", {
        message: analysisError.message,
      });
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

  const rank = resolveRank(rankPoint);
  const streakDays = calculateStreakDays(trackedRows);
  const weeklyActivity = calculateLast7DaysActivity(trackedRows);

  const recent = trackedRows.slice(0, 5).map((row) => {
    const term = termsById.get(row.word_analysis_id) ?? "Kelime";
    const rowDay = toIsoDateUTC(row.last_reviewed_at ?? row.created_at);

    if (row.status === "mastered") {
      return {
        id: row.id,
        type: "mastered",
        title: `'${term}' ustalaşıldı`,
        subtitle: "Öğrenme seviyesi mastered durumuna geldi",
        timeLabel: formatRelativeDay(rowDay),
      };
    }

    if (row.last_reviewed_at) {
      return {
        id: row.id,
        type: "reviewed",
        title: `'${term}' tekrar edildi`,
        subtitle: "Kelime son tekrar akışına eklendi",
        timeLabel: formatRelativeDay(rowDay),
      };
    }

    return {
      id: row.id,
      type: "added",
      title: `'${term}' listene eklendi`,
      subtitle: "Yeni takip edilen kelime",
      timeLabel: formatRelativeDay(rowDay),
    };
  });

  log.info("dashboard_get_ok", {
    trackedWords: totalTrackedWords,
    masteredWords,
    streakDays,
    ms: Math.round(performance.now() - started),
  });

  return NextResponse.json({
    ok: true,
    data: {
      welcomeName:
        profileData?.name?.trim() ||
        user.email?.split("@")[0]?.trim() ||
        "Kullanıcı",
      metrics: {
        volume: volumeMetric,
        masteredWords,
        averageMastery,
        streakDays,
        rankPoint,
        rankTitle: rank.title,
        rankSubtitle: rank.subtitle,
      },
      weeklyActivity,
      recent,
    },
  });
}
