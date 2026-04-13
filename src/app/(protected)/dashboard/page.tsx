"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Flame,
  Medal,
  PlusCircle,
  Search,
  Zap,
} from "lucide-react";

type DashboardData = {
  welcomeName: string;
  metrics: {
    volume: number;
    masteredWords: number;
    averageMastery: number;
    streakDays: number;
    rankPoint: number;
    rankTitle: string;
    rankSubtitle: string;
  };
  weeklyActivity: { label: string; value: number }[];
  recent: {
    id: string;
    type: "added" | "reviewed" | "mastered";
    title: string;
    subtitle: string;
    timeLabel: string;
  }[];
};

type DashboardResponse =
  | { ok: true; data: DashboardData }
  | { ok: false; error: string };

const DEFAULT_WEEK = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(
  (label) => ({ label, value: 0 }),
);

function formatNumber(value: number): string {
  return new Intl.NumberFormat("tr-TR").format(value);
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/dashboard", {
          credentials: "include",
          signal: controller.signal,
        });
        const payload = (await response.json()) as DashboardResponse;
        if (!response.ok || !payload.ok) {
          setError(
            payload.ok ? "Dashboard verileri yüklenemedi." : payload.error,
          );
          return;
        }
        setDashboard(payload.data);
      } catch {
        if (!controller.signal.aborted) {
          setError("Dashboard verileri yüklenemedi.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDashboard();
    return () => controller.abort();
  }, []);

  const activityBars = useMemo(() => {
    const base = dashboard?.weeklyActivity.length
      ? dashboard.weeklyActivity
      : DEFAULT_WEEK;
    const max = Math.max(...base.map((item) => item.value), 1);
    return base.map((item) => {
      const scaled = Math.round((item.value / max) * 100);
      return {
        ...item,
        height: `${Math.max(12, scaled)}%`,
      };
    });
  }, [dashboard?.weeklyActivity]);

  const highlightedBarIndex = useMemo(() => {
    const values = activityBars.map((item) => item.value);
    const max = Math.max(...values, 0);
    if (max <= 0) return -1;
    return values.indexOf(max);
  }, [activityBars]);

  const masteryPercentage = dashboard?.metrics.averageMastery ?? 0;
  const masteryCircle = Math.max(0, Math.min(100, masteryPercentage));
  const circleLength = 176;
  const circleOffset = circleLength * (1 - masteryCircle / 100);

  return (
    <>
      <div className="mb-10 flex items-end justify-between">
        <div>
          <h2 className="font-headline text-on-surface mb-2 text-4xl font-black tracking-tight">
            Cognitive Core
          </h2>
          <p className="font-body text-on-surface-variant">
            {loading
              ? "Dashboard verileri hazırlanıyor..."
              : `Tekrar hoş geldin, ${dashboard?.welcomeName ?? "Kullanıcı"}.`}
          </p>
        </div>
        <div className="border-outline-variant/10 bg-surface-container-low flex items-center gap-2 rounded-full border px-4 py-2">
          <span className="bg-tertiary h-2 w-2 rounded-full" />
          <span className="text-tertiary text-xs font-bold tracking-wider uppercase">
            System Live
          </span>
        </div>
      </div>

      {error ? (
        <div className="bg-error/10 text-error mb-6 rounded-xl px-4 py-3 text-sm font-medium">
          {error}
        </div>
      ) : null}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <div className="glass-panel-shimmer shimmer-card group relative overflow-hidden rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-start justify-between">
              <BookOpen
                className="text-primary/40 h-7 w-7"
                aria-hidden
                strokeWidth={2}
              />
              <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
                Volume
              </span>
            </div>
            <div className="mt-4">
              <p className="font-headline text-on-surface text-3xl font-black">
                {formatNumber(dashboard?.metrics.volume ?? 0)}
              </p>
              <p className="text-on-surface-variant mt-1 text-xs">
                Toplam takip edilen kelime
              </p>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group flex items-center justify-between rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div>
            <p className="text-tertiary/60 mb-1 text-[10px] font-bold tracking-widest uppercase">
              Mastery
            </p>
            <p className="font-headline text-tertiary text-3xl font-black">
              {formatNumber(dashboard?.metrics.masteredWords ?? 0)}
            </p>
            <p className="text-on-surface-variant mt-1 text-xs">
              Mastered kelime adedi
            </p>
          </div>
          <div className="relative h-16 w-16">
            <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 64 64">
              <circle
                className="text-surface-container-highest"
                cx="32"
                cy="32"
                r="28"
                fill="transparent"
                stroke="currentColor"
                strokeWidth="4"
              />
              <circle
                className="text-tertiary"
                cx="32"
                cy="32"
                r="28"
                fill="transparent"
                stroke="currentColor"
                strokeDasharray={String(circleLength)}
                strokeDashoffset={String(circleOffset)}
                strokeWidth="4"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[10px] font-bold">{masteryCircle}%</span>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="mb-4 flex items-start justify-between">
            <Flame
              className="text-secondary h-7 w-7 fill-secondary/20"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-secondary/60 text-[10px] font-bold tracking-widest uppercase">
              Consistency
            </span>
          </div>
          <p className="font-headline text-on-surface text-3xl font-black">
            {dashboard?.metrics.streakDays ?? 0} Gün
          </p>
          <p className="text-on-surface-variant mt-1 text-xs">Daily Flow Streak</p>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="mb-4 flex items-start justify-between">
            <Medal
              className="text-primary h-7 w-7"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
              Status
            </span>
          </div>
          <p className="font-headline text-on-surface truncate text-xl font-black">
            {dashboard?.metrics.rankTitle ?? "Yeni Başlayan"}
          </p>
          <p className="text-on-surface-variant mt-1 text-xs">
            {dashboard?.metrics.rankSubtitle ?? "Fresh Learner"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-8">
        <div className="col-span-12 overflow-hidden rounded-[1.5rem] bg-surface-container-low p-8 lg:col-span-8">
          <div className="mb-10 flex items-center justify-between">
            <div>
              <h3 className="font-headline text-on-surface text-lg font-bold">
                Cognitive Activity
              </h3>
              <p className="text-on-surface-variant text-sm">
                Son 7 gün ekleme &amp; tekrar aktivitesi
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="bg-surface-container-high text-primary-fixed rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                Week
              </button>
            </div>
          </div>
          <div className="relative flex h-64 w-full items-end justify-between px-4 pb-4">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between opacity-5">
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
            </div>
            {activityBars.map((bar, index) => {
              const isHighlight = index === highlightedBarIndex;
              return (
                <div
                  key={`${bar.label}-${index}`}
                  className="flex h-full min-h-0 flex-1 flex-col items-center justify-end gap-4"
                >
                  <div
                    className={`relative w-12 rounded-t-lg group ${isHighlight ? "bg-tertiary/40" : "bg-surface-container-highest"}`}
                    style={{ height: bar.height }}
                  >
                    <div
                      className={`absolute inset-0 rounded-t-lg transition-opacity ${isHighlight ? "bg-tertiary opacity-40 group-hover:opacity-100" : "bg-primary/20 opacity-0 group-hover:opacity-100"}`}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-bold ${isHighlight ? "text-tertiary" : "text-on-surface-variant"}`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="from-secondary-container group shadow-secondary/10 relative col-span-12 flex flex-col justify-between overflow-hidden rounded-[1.5rem] bg-gradient-to-br to-[#060e20] p-8 shadow-2xl lg:col-span-4">
          <div className="bg-secondary/10 absolute top-0 right-0 h-32 w-32 -translate-y-1/2 translate-x-1/2 blur-3xl" />
          <div>
            <h3 className="font-headline text-on-secondary-container mb-2 text-3xl leading-tight font-black">
              Hazır mısın?
            </h3>
            <p className="font-body text-secondary/60 max-w-[200px] text-sm">
              5 dakikalık pratikle tekrar ritmini koru.
            </p>
          </div>
          <button
            type="button"
            className="text-on-secondary bg-secondary group-hover:bg-secondary-fixed mt-8 flex items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all duration-300"
          >
            <Zap className="h-5 w-5" aria-hidden strokeWidth={2} />
            Start 5-min Practice
          </button>
        </div>

        <div className="col-span-12 rounded-[1.5rem] bg-surface-container-low p-8 lg:col-span-12">
          <div className="mb-8 flex items-center justify-between">
            <h3 className="font-headline text-on-surface text-lg font-bold">
              Neural Feed
            </h3>
          </div>
          <div className="space-y-4">
            {(dashboard?.recent ?? []).length === 0 ? (
              <div className="text-on-surface-variant rounded-2xl bg-surface-container-highest/40 p-4 text-sm">
                Henüz dashboard aktivitesi oluşmadı.
              </div>
            ) : (
              (dashboard?.recent ?? []).map((entry) => {
                const isMastered = entry.type === "mastered";
                const isReviewed = entry.type === "reviewed";
                const iconWrapClass = isMastered
                  ? "bg-secondary/10 text-secondary"
                  : isReviewed
                    ? "bg-primary/10 text-primary"
                    : "bg-tertiary/10 text-tertiary";
                const timeColorClass = isMastered
                  ? "group-hover:text-secondary"
                  : isReviewed
                    ? "group-hover:text-primary"
                    : "group-hover:text-tertiary";

                return (
                  <div
                    key={entry.id}
                    className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full ${iconWrapClass}`}
                      >
                        {isMastered ? (
                          <CheckCircle2
                            className="h-5 w-5"
                            aria-hidden
                            strokeWidth={2}
                          />
                        ) : isReviewed ? (
                          <Search className="h-5 w-5" aria-hidden strokeWidth={2} />
                        ) : (
                          <PlusCircle
                            className="h-5 w-5"
                            aria-hidden
                            strokeWidth={2}
                          />
                        )}
                      </div>
                      <div>
                        <p className="text-on-surface text-sm font-bold">
                          {entry.title}
                        </p>
                        <p className="text-on-surface-variant text-xs">
                          {entry.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-on-surface-variant text-xs font-medium transition-colors ${timeColorClass}`}
                    >
                      {entry.timeLabel}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>
  );
}
