"use client";

import { LibraryEntrySheet } from "@/components/library/LibraryEntrySheet";
import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/components/providers/I18nProvider";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import type {
  CommunityFeaturedLeader,
  CommunityTrendingWord,
  CommunityWordOfDay,
} from "@/lib/community-types";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Star,
  TrendingUp,
  User,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export default function CommunityPage() {
  const { t, dictionary, locale } = useI18n();
  const { refreshNonce } = useProtectedPageRefresh();
  const [featured, setFeatured] = useState<CommunityFeaturedLeader[]>([]);
  const [wordOfDay, setWordOfDay] = useState<CommunityWordOfDay | null>(null);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [addMessage, setAddMessage] = useState<string | null>(null);
  const [expertBusy, setExpertBusy] = useState(false);
  const [expertError, setExpertError] = useState<string | null>(null);
  const [trending, setTrending] = useState<CommunityTrendingWord[]>([]);
  const [trendSheetWordAnalysisId, setTrendSheetWordAnalysisId] = useState<string | null>(
    null,
  );
  const trendingScrollRef = useRef<HTMLDivElement>(null);
  const [trendScrollState, setTrendScrollState] = useState({
    canLeft: false,
    canRight: false,
  });

  const updateTrendingScrollState = useCallback(() => {
    const el = trendingScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const max = scrollWidth - clientWidth;
    setTrendScrollState({
      canLeft: scrollLeft > 2,
      canRight: max > 2 && scrollLeft < max - 2,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCommunityLoading(true);
      setCommunityError(null);
      try {
        const res = await fetch("/api/community", { credentials: "include" });
        const j = (await res.json()) as {
          ok?: boolean;
          data?: {
            featured: CommunityFeaturedLeader[];
            trending: CommunityTrendingWord[];
            wordOfDay: CommunityWordOfDay | null;
          };
          error?: string;
        };
        if (!res.ok || !j.ok || !j.data) {
          throw new Error(j.error ?? "load_failed");
        }
        if (!cancelled) {
          setFeatured(j.data.featured ?? []);
          setTrending(j.data.trending ?? []);
          setWordOfDay(j.data.wordOfDay ?? null);
        }
      } catch {
        if (!cancelled) {
          setCommunityError(t("communityPage.errors.loadFailed"));
          setFeatured([]);
          setTrending([]);
          setWordOfDay(null);
        }
      } finally {
        if (!cancelled) setCommunityLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshNonce, t]);

  useEffect(() => {
    if (trending.length === 0) {
      setTrendScrollState({ canLeft: false, canRight: false });
      return;
    }
    const el = trendingScrollRef.current;
    const run = () => updateTrendingScrollState();
    const t = window.setTimeout(run, 0);
    const ro =
      el && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(run)
        : null;
    if (el && ro) ro.observe(el);
    window.addEventListener("resize", run);
    return () => {
      clearTimeout(t);
      ro?.disconnect();
      window.removeEventListener("resize", run);
    };
  }, [trending, updateTrendingScrollState]);

  const scrollTrending = useCallback((direction: "prev" | "next") => {
    const el = trendingScrollRef.current;
    if (!el) return;
    const step = Math.min(Math.round(el.clientWidth * 0.75), 360);
    el.scrollBy({
      left: direction === "next" ? step : -step,
      behavior: "smooth",
    });
  }, []);

  const onTrackWord = useCallback(async () => {
    if (!wordOfDay?.wordAnalysisId || wordOfDay.isTracking) return;
    setAddBusy(true);
    setAddMessage(null);
    try {
      const res = await fetch("/api/community", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wordAnalysisId: wordOfDay.wordAnalysisId }),
      });
      const j = (await res.json()) as {
        ok?: boolean;
        error?: string;
        data?: {
          trackedEntryId: string | null;
          trackStatus: "learning" | "mastered";
        };
      };
      if (!res.ok || !j.ok) {
        throw new Error(j.error ?? "fail");
      }
      setAddMessage(t("communityPage.wordOfDay.addDone"));
      setWordOfDay((prev) =>
        prev
          ? {
              ...prev,
              canAdd: false,
              isTracking: true,
              trackedEntryId: j.data?.trackedEntryId ?? prev.trackedEntryId,
              trackStatus: j.data?.trackStatus ?? "learning",
            }
          : prev,
      );
    } catch {
      setAddMessage(null);
    } finally {
      setAddBusy(false);
    }
  }, [wordOfDay, t]);

  const onMarkExpert = useCallback(async () => {
    if (!wordOfDay?.trackedEntryId || wordOfDay.trackStatus !== "learning") return;
    setExpertBusy(true);
    setExpertError(null);
    try {
      const res = await fetch("/api/library/entries/batch", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: [wordOfDay.trackedEntryId],
          action: "mastered",
        }),
      });
      const j = (await res.json()) as { ok?: boolean };
      if (!res.ok || !j.ok) {
        throw new Error("fail");
      }
      setWordOfDay((prev) =>
        prev ? { ...prev, trackStatus: "mastered" } : prev,
      );
    } catch {
      setExpertError(t("communityPage.wordOfDay.markExpertError"));
    } finally {
      setExpertBusy(false);
    }
  }, [wordOfDay, t]);

  const w = dictionary.communityPage.wordOfDay;

  return (
    <Fragment key={refreshNonce}>
      <ProtectedPageHeader
        marginBottomClass="mb-10"
        title={t("communityPage.title")}
        description={t("communityPage.subtitle")}
      />
      <div className="mx-auto max-w-7xl space-y-12">
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="border-outline-variant/10 group relative overflow-hidden rounded-[2rem] border bg-surface-container-low p-1 lg:col-span-8">
            <div className="absolute inset-0 bg-gradient-to-br from-secondary/10 via-transparent to-transparent opacity-50" />
            <div className="relative flex flex-col items-center gap-8 p-8 md:flex-row md:p-12">
              <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col space-y-6 md:min-h-64">
                <div className="bg-tertiary-container inline-flex w-fit max-w-full shrink-0 items-center gap-2 self-start rounded-full px-3 py-1">
                  <span className="bg-tertiary h-2 w-2 shrink-0 animate-pulse rounded-full" />
                  <span className="text-on-tertiary-container text-[10px] font-bold tracking-widest uppercase">
                    {w.badge}
                  </span>
                </div>
                {communityLoading ? (
                  <div
                    className="flex min-h-[240px] flex-1 flex-col justify-between gap-6"
                    aria-busy="true"
                    aria-label={t("common.loading")}
                  >
                    <div className="max-w-md space-y-4">
                      <Skeleton
                        className="h-3 w-48 max-w-full rounded-full"
                        aria-hidden
                      />
                      <div className="space-y-3">
                        <Skeleton
                          className="h-11 w-[min(100%,18rem)] max-w-full rounded-lg sm:h-14"
                          aria-hidden
                        />
                        <Skeleton className="h-5 w-28 rounded-full" aria-hidden />
                      </div>
                      <Skeleton className="h-px w-12 max-w-full rounded-full" aria-hidden />
                      <div className="space-y-2 pt-0.5">
                        <Skeleton className="h-4 w-full max-w-[20rem]" aria-hidden />
                        <Skeleton className="h-4 w-[92%] max-w-[18rem]" aria-hidden />
                      </div>
                    </div>
                    <div className="pt-2">
                      <Skeleton className="h-12 w-[min(100%,14rem)] rounded-xl" aria-hidden />
                    </div>
                  </div>
                ) : communityError ? (
                  <p className="text-error text-sm">{communityError}</p>
                ) : wordOfDay ? (
                  <>
                    {wordOfDay.source === "library" ? (
                      <p className="text-on-surface-variant text-xs font-medium">
                        {w.fromLibraryNote}
                      </p>
                    ) : null}
                    <div>
                      <h2 className="font-headline text-on-surface mb-2 text-4xl font-black tracking-tight sm:text-5xl">
                        {wordOfDay.term}
                      </h2>
                      <p className="text-secondary flex items-center gap-2 font-medium tracking-wide">
                        {wordOfDay.ipa || "—"}
                        {/* Şimdilik seslendirme oynatıcı kapalı
                        <button
                          type="button"
                          className="text-on-surface-variant hover:text-tertiary transition-colors"
                          aria-label={w.playSoundAria}
                        >
                          <Volume2 className="h-5 w-5" strokeWidth={2} />
                        </button>
                        */}
                      </p>
                    </div>
                    <p className="text-on-surface-variant max-w-md text-base leading-relaxed">
                      {wordOfDay.meaningSnippet || wordOfDay.gloss || "—"}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 pt-4">
                      {!wordOfDay.isTracking ? (
                        <button
                          type="button"
                          disabled={addBusy}
                          onClick={() => void onTrackWord()}
                          className="from-primary to-primary-fixed-dim text-on-primary flex items-center gap-2 rounded-xl bg-gradient-to-r px-6 py-3 font-bold transition-transform hover:scale-105 disabled:opacity-60"
                        >
                          <Plus className="h-4 w-4" aria-hidden strokeWidth={2.5} />
                          {addBusy ? w.addBusy : t("communityPage.wordOfDay.trackWord")}
                        </button>
                      ) : null}
                      {addMessage ? (
                        <span className="text-tertiary self-center text-sm font-semibold">
                          {addMessage}
                        </span>
                      ) : null}
                      {wordOfDay.isTracking &&
                      wordOfDay.trackStatus === "learning" ? (
                        <button
                          type="button"
                          disabled={expertBusy}
                          onClick={() => void onMarkExpert()}
                          className="bg-surface-container-highest/50 text-on-surface hover:bg-surface-container-highest flex items-center gap-2 rounded-xl px-6 py-3 font-semibold backdrop-blur-md transition-colors disabled:opacity-60"
                        >
                          <Star
                            className="h-4 w-4 shrink-0"
                            aria-hidden
                            strokeWidth={2.25}
                          />
                          {expertBusy
                            ? t("communityPage.wordOfDay.markExpertBusy")
                            : t("communityPage.wordOfDay.markExpert")}
                        </button>
                      ) : null}
                      {wordOfDay.isTracking &&
                      wordOfDay.trackStatus === "mastered" ? (
                        <span className="text-tertiary text-sm font-semibold">
                          {t("communityPage.wordOfDay.markExpertDone")}
                        </span>
                      ) : null}
                      {expertError ? (
                        <span className="text-error text-sm">{expertError}</span>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <p className="text-on-surface-variant max-w-md leading-relaxed">{w.empty}</p>
                )}
              </div>
              <div
                className="border-outline-variant/15 relative flex h-64 w-full items-center justify-center overflow-hidden rounded-3xl border bg-gradient-to-br from-secondary/20 via-surface-container-highest/90 to-tertiary/15 shadow-2xl md:w-64 md:shrink-0"
                aria-hidden
              >
                <TrendingUp
                  className="text-secondary h-[7.5rem] w-[7.5rem] drop-shadow-[0_0_28px_rgba(74,225,118,0.22)]"
                  strokeWidth={1.15}
                />
                <div className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/10" />
              </div>
            </div>
          </div>

          <div className="border-outline-variant/10 flex min-h-[320px] flex-col rounded-[2rem] border bg-surface-container-low p-8 lg:col-span-4">
            <div className="mb-8 flex shrink-0 items-center justify-between">
              <h3 className="font-headline text-on-surface-variant text-xl font-bold tracking-tight">
                {dictionary.communityPage.leaderboard.title}
              </h3>
              <Award className="text-secondary h-6 w-6" aria-hidden />
            </div>
            {communityLoading ? (
              <div
                className="flex min-h-[300px] flex-1 flex-col justify-start space-y-4"
                aria-busy="true"
                aria-label={t("common.loading")}
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={`leader-sk-${i}`}
                    className="flex items-center gap-4 rounded-2xl p-3"
                  >
                    <Skeleton className="h-5 w-6 shrink-0" aria-hidden />
                    <Skeleton className="h-10 w-10 shrink-0 rounded-xl" aria-hidden />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-[min(100%,11rem)] max-w-full" aria-hidden />
                      <Skeleton className="h-3 w-24" aria-hidden />
                    </div>
                    <div className="w-2 shrink-0" aria-hidden />
                  </div>
                ))}
              </div>
            ) : (
              <div className="min-h-[300px] space-y-4">
                {featured.map((l, i) => (
                  <div
                    key={l.userId}
                    className="hover:bg-surface-container flex items-center gap-4 rounded-2xl p-3 transition-colors"
                  >
                    <div
                      className={`flex w-6 items-center justify-center font-bold ${i === 0 ? "text-tertiary" : "text-on-surface-variant"}`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </div>
                    <div className="border-outline-variant/20 bg-surface-container-highest flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border">
                      <User className="text-on-surface-variant h-5 w-5" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-on-surface truncate text-sm font-bold">{l.displayName}</p>
                      <p className="text-on-surface-variant text-[10px]">
                        {t("communityPage.leaderboard.pointsLine", {
                          points: l.rankPoint.toLocaleString(),
                        })}
                      </p>
                    </div>
                    {i === 0 ? (
                      <div className="bg-tertiary h-2 w-2 shrink-0 rounded-full" />
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="min-h-[280px] space-y-6">
          <div className="flex items-end justify-between px-2">
            <div>
              <h3 className="font-headline text-on-surface text-2xl font-bold tracking-tight">
                {dictionary.communityPage.trending.title}
              </h3>
              <p className="text-on-surface-variant mt-1 text-sm leading-relaxed">
                {dictionary.communityPage.trending.subtitle}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={
                  communityLoading || !trendScrollState.canLeft || trending.length === 0
                }
                onClick={() => scrollTrending("prev")}
                className="border-outline-variant/20 text-on-surface-variant hover:bg-surface-container-high flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:pointer-events-none disabled:opacity-35"
                aria-label={dictionary.communityPage.trending.prevAria}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={
                  communityLoading || !trendScrollState.canRight || trending.length === 0
                }
                onClick={() => scrollTrending("next")}
                className="border-outline-variant/20 text-on-surface-variant hover:bg-surface-container-high flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:pointer-events-none disabled:opacity-35"
                aria-label={dictionary.communityPage.trending.nextAria}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div
            ref={trendingScrollRef}
            onScroll={updateTrendingScrollState}
            className="touch-pan-x flex min-h-[156px] gap-4 overflow-x-auto overscroll-x-contain pb-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
          >
            {communityLoading ? (
              <>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={`trend-sk-${i}`}
                    className="border-outline-variant/10 flex min-h-[124px] w-48 shrink-0 flex-col justify-center gap-3 rounded-2xl border bg-surface-container-high p-5"
                    aria-hidden
                  >
                    <Skeleton className="h-2.5 w-14" />
                    <Skeleton className="h-7 w-[70%] max-w-[9rem]" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                ))}
                <span className="sr-only">{t("common.loading")}</span>
              </>
            ) : trending.length === 0 ? (
              <p className="text-on-surface-variant flex min-h-[156px] items-center px-2 text-sm">
                {dictionary.communityPage.trending.empty}
              </p>
            ) : (
              trending.map((row) => (
                <button
                  key={`${row.rank}-${row.wordAnalysisId}`}
                  type="button"
                  onClick={() => setTrendSheetWordAnalysisId(row.wordAnalysisId)}
                  className="border-transparent hover:border-secondary/20 group min-h-[124px] w-48 shrink-0 cursor-pointer rounded-2xl border bg-surface-container-high p-5 text-left transition-colors hover:bg-surface-bright"
                  aria-label={t("communityPage.trending.openDetailAria", { term: row.term })}
                >
                  <p
                    className={`mb-2 text-[10px] font-bold ${row.rank === 1 ? "text-tertiary" : "text-on-surface-variant"}`}
                  >
                    {t("communityPage.trending.cardLabel", { rank: row.rank })}
                  </p>
                  <h4 className="mb-1 text-lg font-bold">{row.term}</h4>
                  <p className="text-on-surface-variant text-xs">
                    {t("communityPage.trending.viewCountLine", {
                      count: new Intl.NumberFormat(locale).format(row.viewCount),
                    })}
                  </p>
                </button>
              ))
            )}
          </div>
        </section>

        {/*
        Seçilmiş akış paketleri — şimdilik kapalı. Açarken: PACK_ROWS, badgeClass, packs useMemo
        ve Link, ArrowRight, Zap, useMemo importlarını geri ekleyin.

        <section className="space-y-8">
          <div className="flex items-center justify-between px-2">
            <h3 className="font-headline text-on-surface text-2xl font-bold tracking-tight">
              {dictionary.communityPage.packs.sectionTitle}
            </h3>
            <Link
              href="/library"
              className="text-secondary group flex items-center gap-1 text-sm font-bold"
            >
              {dictionary.communityPage.packs.exploreAll}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packs.map((row) => (
              <div
                key={row.pack.title}
                className="bg-surface-container-high group relative aspect-[16/10] cursor-pointer overflow-hidden rounded-3xl"
              >
                <img
                  alt={row.pack.title}
                  className="absolute inset-0 h-full w-full object-cover brightness-[0.4] transition-transform duration-500 group-hover:scale-110 group-hover:brightness-[0.6]"
                  src={row.image}
                  width={640}
                  height={400}
                />
                <div className="from-background via-background/20 absolute inset-0 bg-gradient-to-t to-transparent" />
                <div className="absolute right-6 top-6 opacity-0 transition-opacity group-hover:opacity-100">
                  <Zap className="h-6 w-6 text-white" aria-hidden />
                </div>
                <div className="absolute bottom-0 left-0 w-full p-6">
                  <span
                    className={`mb-3 inline-block rounded px-2 py-1 text-[10px] font-bold ${badgeClass[row.badge]}`}
                  >
                    {row.pack.words}
                  </span>
                  <h4
                    className={`text-on-surface text-xl font-extrabold tracking-tight transition-colors ${row.titleHover}`}
                  >
                    {row.pack.title}
                  </h4>
                  <p className="text-on-surface-variant mt-1 text-sm">{row.pack.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        */}
      </div>

      <LibraryEntrySheet
        open={trendSheetWordAnalysisId !== null}
        wordAnalysisId={trendSheetWordAnalysisId}
        trackedEntryId={null}
        onClose={() => setTrendSheetWordAnalysisId(null)}
      />

      <div className="border-secondary/20 bg-surface-container-highest fixed bottom-6 right-8 z-50 flex items-center gap-3 rounded-full border px-4 py-3 shadow-2xl backdrop-blur-xl">
        <div className="relative">
          <Sparkles className="text-secondary h-5 w-5 animate-pulse" />
          <span className="bg-tertiary absolute -top-1 -right-1 h-2 w-2 rounded-full" />
        </div>
        <span className="text-on-surface text-xs font-bold">
          {dictionary.communityPage.engine.label}{" "}
          <span className="text-tertiary">{dictionary.communityPage.engine.status}</span>
        </span>
      </div>
    </Fragment>
  );
}
