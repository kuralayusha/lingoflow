"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/components/providers/I18nProvider";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import { useAnimatedInteger } from "@/hooks/use-animated-integer";
import { useExtensionVersionProbe } from "@/hooks/use-extension-version-probe";
import { getDashboard } from "@/lib/client-api";
import { getExtensionInstallUrl } from "@/lib/extension-install-url";
import { EXTENSION_PACKAGE_VERSION } from "@/lib/extension-version";
import { queryKeys } from "@/lib/query-keys";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  Medal,
  Plus,
  PlusCircle,
  Puzzle,
  Search,
  Zap,
} from "lucide-react";

type DashboardData = {
  welcomeName: string;
  /** Sunucunun kullandığı takvim günü (profil saat diliminde), YYYY-MM-DD */
  calendarToday: string;
  metrics: {
    volume: number;
    masteredWords: number;
    averageMastery: number;
    streakDays: number;
    rankPoint: number;
  };
  weeklyActivity: { isoDate: string; value: number }[];
  recent: {
    id: string;
    type: "added" | "reviewed" | "mastered";
    term: string;
    occurredAt: string;
  }[];
};

function formatNumber(value: number, locale: string): string {
  const tag = locale === "tr" ? "tr-TR" : "en-US";
  return new Intl.NumberFormat(tag).format(value);
}

export default function DashboardPage() {
  const { dictionary, locale, t } = useI18n();
  const { refreshNonce } = useProtectedPageRefresh();
  const extensionInstallUrl = getExtensionInstallUrl();
  const extensionVersionProbe = useExtensionVersionProbe();
  const dashboardQuery = useQuery<DashboardData>({
    queryKey: queryKeys.dashboard(refreshNonce),
    queryFn: getDashboard,
  });

  const loading = dashboardQuery.isPending;
  const dashboard = dashboardQuery.data ?? null;
  const error =
    dashboardQuery.isError && dashboardQuery.error
      ? dashboardQuery.error.message || t("dashboard.errors.loadFailed")
      : null;

  const awaitingData = (loading || !dashboard) && !error;

  const activityBars = useMemo(() => {
    const dayLabelMap: Record<number, string> = {
      0: dictionary.dashboard.activity.days.sun,
      1: dictionary.dashboard.activity.days.mon,
      2: dictionary.dashboard.activity.days.tue,
      3: dictionary.dashboard.activity.days.wed,
      4: dictionary.dashboard.activity.days.thu,
      5: dictionary.dashboard.activity.days.fri,
      6: dictionary.dashboard.activity.days.sat,
    };
    const base = dashboard?.weeklyActivity ?? [];
    const max = Math.max(...base.map((item) => item.value), 1);
    return base.map((item) => {
      const day = new Date(`${item.isoDate}T00:00:00Z`).getUTCDay();
      const scaled = Math.round((item.value / max) * 100);
      const heightPercent = Math.max(12, scaled);
      return {
        label: dayLabelMap[day] ?? "",
        value: item.value,
        height: `${heightPercent}%`,
      };
    });
  }, [dashboard, dictionary.dashboard.activity.days]);

  const animatedVolume = useAnimatedInteger(dashboard?.metrics.volume ?? 0, {
    disabled: loading,
  });
  const animatedMastered = useAnimatedInteger(
    dashboard?.metrics.masteredWords ?? 0,
    { disabled: loading },
  );
  const animatedStreak = useAnimatedInteger(
    dashboard?.metrics.streakDays ?? 0,
    { disabled: loading },
  );

  const rank = useMemo(() => {
    if (!dashboard) {
      return { title: "", subtitle: "" };
    }
    const points = dashboard.metrics.rankPoint ?? 0;
    if (points >= 2000) {
      return {
        title: dictionary.dashboard.metrics.rank.masterTitle,
        subtitle: dictionary.dashboard.metrics.rank.masterSubtitle,
      };
    }
    if (points >= 1000) {
      return {
        title: dictionary.dashboard.metrics.rank.voyagerTitle,
        subtitle: dictionary.dashboard.metrics.rank.voyagerSubtitle,
      };
    }
    if (points >= 300) {
      return {
        title: dictionary.dashboard.metrics.rank.hunterTitle,
        subtitle: dictionary.dashboard.metrics.rank.hunterSubtitle,
      };
    }
    return {
      title: dictionary.dashboard.metrics.rank.beginnerTitle,
      subtitle: dictionary.dashboard.metrics.rank.beginnerSubtitle,
    };
  }, [dashboard, dictionary.dashboard.metrics.rank]);

  function formatRelativeDay(isoDate: string): string {
    const todayIso =
      dashboard?.calendarToday ?? new Date().toISOString().slice(0, 10);
    if (isoDate === todayIso) return dictionary.dashboard.feed.time.today;
    const today = new Date(`${todayIso}T12:00:00Z`);
    const target = new Date(`${isoDate}T12:00:00Z`);
    const diffMs = today.getTime() - target.getTime();
    const diffDays = Math.max(1, Math.round(diffMs / 86_400_000));
    if (diffDays === 1) return dictionary.dashboard.feed.time.yesterday;
    return t("dashboard.feed.time.daysAgo", { count: diffDays });
  }

  function formatFeedEntry(entry: DashboardData["recent"][number]) {
    const term = entry.term || dictionary.dashboard.feed.fallbackTerm;
    if (entry.type === "mastered") {
      return {
        title: t("dashboard.feed.entry.masteredTitle", { term }),
        subtitle: dictionary.dashboard.feed.entry.masteredSubtitle,
      };
    }
    if (entry.type === "reviewed") {
      return {
        title: t("dashboard.feed.entry.reviewedTitle", { term }),
        subtitle: dictionary.dashboard.feed.entry.reviewedSubtitle,
      };
    }
    return {
      title: t("dashboard.feed.entry.addedTitle", { term }),
      subtitle: dictionary.dashboard.feed.entry.addedSubtitle,
    };
  }

  return (
    <>
      <ProtectedPageHeader
        title={dictionary.dashboard.title}
        description={
          loading
            ? dictionary.dashboard.preparing
            : t("dashboard.welcomeBack", {
                name:
                  dashboard?.welcomeName ??
                  dictionary.dashboard.defaultUserName,
              })
        }
        actions={
          <div className="border-outline-variant/10 bg-surface-container-low flex w-full max-w-full items-center justify-center gap-2 rounded-full border px-3 py-2 sm:w-auto sm:justify-start sm:px-4">
            <span className="bg-tertiary h-2 w-2 rounded-full" />
            <span className="text-tertiary text-xs font-bold tracking-wider uppercase">
              {dictionary.dashboard.systemLive}
            </span>
          </div>
        }
      />

      {error ? (
        <div className="bg-error/10 text-error mb-6 rounded-xl px-4 py-3 text-sm font-medium">
          {error}
        </div>
      ) : null}

      <div
        className={`mb-6 grid grid-cols-1 gap-4 transition-opacity duration-300 sm:mb-8 sm:gap-6 md:grid-cols-2 lg:grid-cols-4 ${
          awaitingData ? "opacity-90" : "opacity-100"
        }`}
      >
        <div className="glass-panel-shimmer shimmer-card group relative overflow-hidden rounded-2xl p-4 transition-all duration-300 hover:scale-[1.02] sm:p-6">
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-start justify-between">
              <BookOpen
                className="text-on-primary-container h-7 w-7"
                aria-hidden
                strokeWidth={2}
              />
              <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
                {dictionary.dashboard.metrics.volume}
              </span>
            </div>
            <div className="mt-4">
              <div className="min-h-[2.25rem]">
                {awaitingData ? (
                  <Skeleton
                    className="h-[2.25rem] w-24 max-w-full rounded-md"
                    aria-hidden
                  />
                ) : (
                  <p className="font-headline text-on-surface text-3xl font-black leading-none">
                    {formatNumber(animatedVolume, locale)}
                  </p>
                )}
              </div>
              <p className="text-on-surface-variant mt-1 text-xs leading-normal">
                {dictionary.dashboard.metrics.volumeDescription}
              </p>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group relative overflow-hidden rounded-2xl p-4 transition-all duration-300 hover:scale-[1.02] sm:p-6">
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-start justify-between">
              <Award
                className="text-on-tertiary-container h-7 w-7"
                aria-hidden
                strokeWidth={2}
              />
              <span className="text-tertiary/60 text-[10px] font-bold tracking-widest uppercase">
                {dictionary.dashboard.metrics.mastery}
              </span>
            </div>
            <div className="mt-4">
              <div className="min-h-[2.25rem]">
                {awaitingData ? (
                  <Skeleton
                    className="h-[2.25rem] w-24 max-w-full rounded-md"
                    aria-hidden
                  />
                ) : (
                  <p className="font-headline text-on-surface text-3xl font-black leading-none">
                    {formatNumber(animatedMastered, locale)}
                  </p>
                )}
              </div>
              <p className="text-on-surface-variant mt-1 text-xs leading-normal">
                {dictionary.dashboard.metrics.masteryDescription}
              </p>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-4 transition-all duration-300 hover:scale-[1.02] sm:p-6">
          <div className="mb-4 flex items-start justify-between">
            <Flame
              className="text-secondary h-7 w-7 fill-secondary/20"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-secondary/60 text-[10px] font-bold tracking-widest uppercase">
              {dictionary.dashboard.metrics.consistency}
            </span>
          </div>
          <div className="min-h-[2.25rem]">
            {awaitingData ? (
              <Skeleton
                className="h-[2.25rem] w-28 max-w-full rounded-md"
                aria-hidden
              />
            ) : (
              <p className="font-headline text-on-surface text-3xl font-black leading-none">
                {t("dashboard.metrics.streakDays", {
                  count: animatedStreak,
                })}
              </p>
            )}
          </div>
          <p className="text-on-surface-variant mt-1 text-xs leading-normal">
            {dictionary.dashboard.metrics.dailyFlowStreak}
          </p>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-4 transition-all duration-300 hover:scale-[1.02] sm:p-6">
          <div className="mb-4 flex items-start justify-between">
            <Medal
              className="text-primary h-7 w-7"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
              {dictionary.dashboard.metrics.status}
            </span>
          </div>
          {awaitingData ? (
            <div className="flex min-h-[2.875rem] flex-col gap-1">
              <Skeleton
                className="h-7 w-full max-w-[12rem] rounded-md"
                aria-hidden
              />
              <Skeleton
                className="h-3.5 w-full max-w-[10rem] rounded-md"
                aria-hidden
              />
            </div>
          ) : (
            <>
              <p className="font-headline text-on-surface truncate text-xl font-black leading-tight">
                {rank.title}
              </p>
              <p className="text-on-surface-variant mt-1 text-xs leading-normal">
                {rank.subtitle}
              </p>
            </>
          )}
        </div>
      </div>

      <div className="border-outline-variant/15 bg-surface-container-low mb-6 flex h-fit max-h-none flex-col gap-4 rounded-[1.5rem] border p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:p-6">
        <div className="flex min-w-0 flex-1 gap-4">
          <div className="bg-secondary/15 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
            <Puzzle className="text-secondary h-6 w-6" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0">
            <h3 className="font-headline text-on-surface text-lg font-bold">
              {dictionary.dashboard.extension.title}
            </h3>
            <p className="text-on-surface-variant mt-1 text-sm leading-relaxed">
              {dictionary.dashboard.extension.subtitle}
            </p>
            <div className="border-outline-variant/10 mt-4 space-y-1 rounded-xl border bg-surface-container-highest/40 p-3">
              <p className="text-on-surface-variant text-[10px] font-bold tracking-widest uppercase">
                {dictionary.settings.extension.packagedVersionLabel}
              </p>
              <p className="text-on-surface font-mono text-sm font-semibold">
                v{EXTENSION_PACKAGE_VERSION}
              </p>
              <p className="text-on-surface-variant text-xs">
                {t("settings.extension.latestBuildLine", {
                  version: extensionVersionProbe.latest,
                })}
              </p>
              {extensionVersionProbe.installed ? (
                <p className="text-on-surface-variant text-xs">
                  {t("settings.extension.installedBuildLine", {
                    version: extensionVersionProbe.installed,
                  })}
                </p>
              ) : (
                <p className="text-on-surface-variant text-xs italic">
                  {dictionary.settings.extension.extensionNotDetectedHint}
                </p>
              )}
              {extensionVersionProbe.outdated ? (
                <p className="text-error mt-2 text-sm font-medium">
                  {dictionary.settings.extension.updateAvailableNotice}
                </p>
              ) : null}
            </div>
          </div>
        </div>
        {extensionInstallUrl ? (
          <a
            href={extensionInstallUrl}
            download
            className="bg-secondary text-on-secondary-fixed hover:brightness-110 focus-visible:ring-secondary/50 flex w-full shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm font-bold transition-all focus-visible:ring-2 focus-visible:outline-none sm:w-auto sm:self-center"
          >
            <Download className="h-5 w-5" strokeWidth={2} aria-hidden />
            {dictionary.settings.extension.downloadButton}
          </a>
        ) : null}
      </div>

      <div className="grid grid-cols-12 gap-6 lg:gap-8">
        <div className="col-span-12 overflow-hidden rounded-[1.5rem] bg-surface-container-low p-4 sm:p-6 lg:col-span-8 lg:p-8">
          <div className="mb-6 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-headline text-on-surface text-lg font-bold">
                {dictionary.dashboard.activity.title}
              </h3>
              <p className="text-on-surface-variant text-sm">
                {dictionary.dashboard.activity.subtitle}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className="bg-surface-container-high text-primary-fixed rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                {dictionary.dashboard.activity.week}
              </button>
            </div>
          </div>
          <div className="relative flex h-52 w-full min-w-0 items-end justify-between px-1 pb-3 sm:h-64 sm:px-4 sm:pb-4">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between opacity-5">
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
            </div>
            {awaitingData
              ? Array.from({ length: 7 }).map((_, index) => (
                  <div
                    key={`chart-sk-${index}`}
                    className="group/bar flex h-full min-h-0 flex-1 flex-col items-center justify-end gap-4"
                  >
                    <div className="relative flex min-h-0 w-8 flex-1 flex-col justify-end sm:w-12">
                      <div
                        className="bg-surface-container-highest/70 relative w-full animate-pulse overflow-hidden rounded-t-lg"
                        style={{ height: "12%" }}
                      />
                    </div>
                    <Skeleton className="h-3 w-6 sm:w-8" aria-hidden />
                  </div>
                ))
              : null}
            {!awaitingData
              ? activityBars.map((bar, index) => {
              const isHighlight = bar.value > 0;
              const staggerMs = index * 80;
              const barTransition =
                "height 680ms cubic-bezier(0.34, 1.28, 0.64, 1)";
              return (
                <div
                  key={`${bar.label}-${index}`}
                  className="group/bar flex h-full min-h-0 flex-1 flex-col items-center justify-end gap-4"
                >
                  <div className="relative flex min-h-0 w-8 flex-1 flex-col justify-end sm:w-12">
                    <div
                      className={`relative w-full overflow-visible rounded-t-lg ${isHighlight ? "bg-tertiary/40" : "bg-surface-container-highest"}`}
                      style={{
                        height: !awaitingData ? bar.height : "0%",
                        transition: barTransition,
                        transitionDelay: `${staggerMs}ms`,
                      }}
                    >
                      <span
                        className="bg-surface-container-highest text-on-surface pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 -translate-x-1/2 rounded-md px-2 py-0.5 text-[11px] font-bold whitespace-nowrap opacity-0 shadow-md transition-opacity duration-150 group-hover/bar:opacity-100"
                        aria-hidden
                      >
                        {formatNumber(bar.value, locale)}
                      </span>
                      <div
                        className={`absolute inset-0 rounded-t-lg transition-opacity ${isHighlight ? "bg-tertiary opacity-40 group-hover/bar:opacity-100" : "bg-primary/20 opacity-0 group-hover/bar:opacity-100"}`}
                      />
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold ${isHighlight ? "text-tertiary" : "text-on-surface-variant"}`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })
              : null}
          </div>
        </div>

        <div className="from-secondary-container group shadow-secondary/10 relative col-span-12 flex min-h-[240px] flex-col overflow-hidden rounded-[1.5rem] bg-gradient-to-br to-[#060e20] p-4 shadow-2xl sm:min-h-[280px] sm:p-6 lg:col-span-4 lg:p-8">
          <div className="bg-secondary/10 absolute top-0 right-0 h-32 w-32 -translate-y-1/2 translate-x-1/2 blur-3xl" />
          <div className="relative z-10 shrink-0">
            <h3 className="font-headline text-on-secondary-container mb-2 text-2xl leading-tight font-black sm:text-3xl">
              {dictionary.dashboard.practice.title}
            </h3>
            <p className="font-body text-secondary/60 max-w-[200px] text-sm">
              {dictionary.dashboard.practice.subtitle}
            </p>
          </div>

          <div
            className="relative z-[1] flex flex-1 flex-col items-center justify-center py-6"
            aria-hidden
          >
            <div className="pointer-events-none flex items-center justify-center gap-3 sm:gap-5">
              <Plus
                className="text-on-secondary-container h-8 w-8 opacity-[0.12] sm:h-10 sm:w-10"
                strokeWidth={1.5}
              />
              <Flame
                className="text-secondary h-28 w-28 opacity-[0.14] sm:h-36 sm:w-36 md:h-40 md:w-40"
                strokeWidth={1.15}
              />
              <Plus
                className="text-on-secondary-container h-8 w-8 opacity-[0.12] sm:h-10 sm:w-10"
                strokeWidth={1.5}
              />
            </div>
          </div>

          <button
            type="button"
            className="text-on-secondary bg-secondary group-hover:bg-secondary-fixed relative z-10 mt-auto flex w-full shrink-0 items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all duration-300"
          >
            <Zap className="h-5 w-5" aria-hidden strokeWidth={2} />
            {dictionary.dashboard.practice.button}
          </button>
        </div>

        <div className="col-span-12 rounded-[1.5rem] bg-surface-container-low p-4 sm:p-6 lg:col-span-12 lg:p-8">
          <div className="mb-6 flex items-center justify-between sm:mb-8">
            <h3 className="font-headline text-on-surface text-lg font-bold">
              {dictionary.dashboard.feed.title}
            </h3>
          </div>
          <div className="space-y-4">
            {awaitingData ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={`feed-sk-${i}`}
                  className="bg-surface-container-highest/40 flex items-center justify-between rounded-2xl p-4"
                >
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 shrink-0 rounded-full" aria-hidden />
                    <div className="min-w-0 space-y-2">
                      <Skeleton className="h-4 w-48 max-w-[70vw]" aria-hidden />
                      <Skeleton className="h-3 w-32" aria-hidden />
                    </div>
                  </div>
                  <Skeleton className="h-3 w-16 shrink-0" aria-hidden />
                </div>
              ))
            ) : (dashboard?.recent ?? []).length === 0 ? (
              <div className="text-on-surface-variant rounded-2xl bg-surface-container-highest/40 p-4 text-sm">
                {dictionary.dashboard.feed.empty}
              </div>
            ) : (
              (dashboard?.recent ?? []).map((entry) => {
                const entryText = formatFeedEntry(entry);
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
                    className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex flex-col gap-3 rounded-2xl p-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 items-center gap-3 sm:gap-4">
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
                          <Search
                            className="h-5 w-5"
                            aria-hidden
                            strokeWidth={2}
                          />
                        ) : (
                          <PlusCircle
                            className="h-5 w-5"
                            aria-hidden
                            strokeWidth={2}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-on-surface break-words text-sm font-bold">
                          {entryText.title}
                        </p>
                        <p className="text-on-surface-variant text-xs">
                          {entryText.subtitle}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-on-surface-variant shrink-0 self-start text-xs font-medium transition-colors sm:self-center ${timeColorClass}`}
                    >
                      {formatRelativeDay(entry.occurredAt)}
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
