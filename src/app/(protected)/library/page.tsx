"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { LibraryWordCheckbox } from "@/components/library/LibraryWordCheckbox";
import { useI18n } from "@/components/providers/I18nProvider";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import { LibraryEntrySheet } from "@/components/library/LibraryEntrySheet";
import type { LibraryEntryListItem } from "@/lib/library-api";
import {
  BadgeCheck,
  Calendar,
  FolderOpen,
  LayoutGrid,
  List,
  Loader2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";

type BarVariant = "success" | "error";

const EMPTY_ILLUSTRATION =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBpUQWpXwzkGdWdSGbZG8R63-f-9L8Vi3loXBDY7JOwsd9ODqWum2y5Ip7J087CKwr1bHArxMPR9YPacsyQA_N6JMxfuvx5Viy7T9nohzmEbPb_HEXoc21vy4231UUzVs7ZOKkZ9Ycbw2sIg-hQgkWSq9vS65SZZGCVkDB33aZ7OtImTYCvqKTU_g6Y8vbF2IV4jS_YekTDq2x1I0XEelJaBsbQKAWQYpro-WUwp5gXTZEaquo489Al8dp-fJFaFTeyP1qZXnEdJDju";

function masteryVariant(m: number): BarVariant {
  return m < 40 ? "error" : "success";
}

function MasteryTrack({ mastery, variant }: { mastery: number; variant: BarVariant }) {
  return (
    <div className="bg-surface-container-highest h-1 w-full overflow-hidden rounded-full">
      <div
        className={`h-full ${variant === "error" ? "bg-error" : "bg-tertiary shadow-[0_0_10px_rgba(74,225,118,0.4)]"}`}
        style={{ width: `${Math.min(100, Math.max(0, mastery))}%` }}
      />
    </div>
  );
}

function MasteryBar({
  mastery,
  variant,
  masteryLabel,
}: {
  mastery: number;
  variant: BarVariant;
  masteryLabel: string;
}) {
  return (
    <div>
      <div className="text-on-surface-variant mb-1 flex justify-between text-[10px] font-bold tracking-widest uppercase">
        <span>{masteryLabel}</span>
        <span>{Math.round(mastery)}%</span>
      </div>
      <MasteryTrack mastery={mastery} variant={variant} />
    </div>
  );
}

function MasteryBarCompact({ mastery, variant }: { mastery: number; variant: BarVariant }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="min-w-0 flex-1">
        <MasteryTrack mastery={mastery} variant={variant} />
      </div>
      <span className="text-on-surface w-10 shrink-0 text-right text-xs font-bold tabular-nums">
        {Math.round(mastery)}%
      </span>
    </div>
  );
}

type LangOption = { code: string; label: string };

type EntriesResponse = {
  ok: boolean;
  data?: {
    items: LibraryEntryListItem[];
    totalCount: number;
    hasMore: boolean;
    nextCursor: string | null;
    availableSourceLangs: LangOption[];
  };
  error?: string;
};

export default function LibraryPage() {
  const { t, dictionary, locale } = useI18n();
  const { refreshNonce } = useProtectedPageRefresh();
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sourceLang, setSourceLang] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "learning" | "mastered">("all");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");

  const [items, setItems] = useState<LibraryEntryListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [availableLangs, setAvailableLangs] = useState<LangOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [sheetTrackedId, setSheetTrackedId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  /** Sidebar yumuşak yenilemede true; sadece o zaman liste anında boşalır. */
  const prevRefreshNonceRef = useRef(refreshNonce);
  /** Son tek tıklanan satır indeksi (Shift+aralık seçiminin başlangıcı). */
  const lastAnchorIndexRef = useRef<number | null>(null);
  const filterKey = useMemo(
    () => `${sourceLang}|${statusFilter}|${sort}`,
    [sourceLang, statusFilter, sort],
  );

  const formatLastPracticed = useCallback(
    (iso: string | null) => {
      if (!iso) return t("libraryPage.lastPracticedNone");
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return t("libraryPage.lastPracticedNone");
      const dateStr = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(d);
      return t("libraryPage.lastPracticedWithDate", { date: dateStr });
    },
    [locale, t],
  );

  const fetchPage = useCallback(
    async (cursor: string | null, append: boolean) => {
      const params = new URLSearchParams();
      params.set("sourceLang", sourceLang);
      params.set("status", statusFilter);
      params.set("sort", sort);
      params.set("limit", "50");
      if (cursor) params.set("cursor", cursor);

      const res = await fetch(`/api/library/entries?${params.toString()}`, {
        credentials: "include",
      });
      const json = (await res.json()) as EntriesResponse;
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error ?? t("libraryPage.errors.listLoadFailed"));
      }
      const d = json.data;
      if (append) {
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const extra = d.items.filter((x) => !seen.has(x.id));
          return [...prev, ...extra];
        });
      } else {
        setItems(d.items);
        setAvailableLangs(d.availableSourceLangs);
      }
      setTotalCount(d.totalCount);
      setHasMore(d.hasMore);
      setNextCursor(d.nextCursor);
    },
    [sourceLang, statusFilter, sort, t],
  );

  useEffect(() => {
    let cancelled = false;
    const softNavRefresh = prevRefreshNonceRef.current !== refreshNonce;
    prevRefreshNonceRef.current = refreshNonce;

    if (softNavRefresh) {
      setItems([]);
      setTotalCount(0);
      setAvailableLangs([]);
      setSelectedIds(new Set());
      setSheetTrackedId(null);
    }
    setNextCursor(null);
    setHasMore(false);
    setListError(null);
    setLoading(true);
    void (async () => {
      try {
        await fetchPage(null, false);
      } catch (e) {
        if (!cancelled) {
          setListError(e instanceof Error ? e.message : t("libraryPage.errors.generic"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filterKey, fetchPage, t, refreshNonce]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || !nextCursor || loading) return;
    setLoadingMore(true);
    setListError(null);
    try {
      await fetchPage(nextCursor, true);
    } catch (e) {
      setListError(e instanceof Error ? e.message : t("libraryPage.errors.generic"));
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, hasMore, nextCursor, loadingMore, loading, t]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { root: null, rootMargin: "240px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadMore, items.length]);

  useEffect(() => {
    lastAnchorIndexRef.current = null;
  }, [filterKey]);

  const handleCheckboxClick = useCallback(
    (e: MouseEvent<HTMLInputElement>, index: number) => {
      if (e.shiftKey && lastAnchorIndexRef.current !== null) {
        e.preventDefault();
        const a = lastAnchorIndexRef.current;
        const lo = Math.min(a, index);
        const hi = Math.max(a, index);
        setSelectedIds((prev) => {
          const n = new Set(prev);
          for (let i = lo; i <= hi; i++) {
            const it = items[i];
            if (it) n.add(it.id);
          }
          return n;
        });
      }
    },
    [items],
  );

  const handleCheckboxChange = useCallback((entryId: string, index: number, next: boolean) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (next) n.add(entryId);
      else n.delete(entryId);
      return n;
    });
    lastAnchorIndexRef.current = index;
  }, []);

  async function runBatch(action: "mastered" | "learning") {
    if (selectedIds.size === 0 || batchBusy) return;
    setBatchBusy(true);
    setListError(null);
    try {
      const res = await fetch("/api/library/entries/batch", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ids: [...selectedIds], action }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error ?? t("libraryPage.errors.updateFailed"));
      }
      setSelectedIds(new Set());
      lastAnchorIndexRef.current = null;
      await fetchPage(null, false);
    } catch (e) {
      setListError(e instanceof Error ? e.message : t("libraryPage.errors.generic"));
    } finally {
      setBatchBusy(false);
    }
  }

  const langOptions: { value: string; label: string }[] = useMemo(() => {
    const rest = availableLangs.map((l) => ({
      value: l.code,
      label: `${l.label} (${l.code})`,
    }));
    return [{ value: "all", label: dictionary.libraryPage.filters.allLanguages }, ...rest];
  }, [availableLangs, dictionary.libraryPage.filters.allLanguages]);

  const emptyLibrary = !loading && totalCount === 0;

  return (
    <div className="relative">
      <div
        className="pointer-events-none fixed -bottom-48 -left-48 z-0 h-[600px] w-[600px] rounded-full bg-primary/5 blur-[150px]"
        aria-hidden
      />

      <ProtectedPageHeader
        marginBottomClass="mb-8"
        title={dictionary.appSidebar.nav.library}
        description={
          loading && !items.length
            ? t("libraryPage.ellipsis")
            : t("libraryPage.subtitle", {
                count: new Intl.NumberFormat(locale).format(totalCount),
              })
        }
        actions={
          <div className="flex gap-4">
            <div
              className="bg-surface-container-low flex rounded-lg p-1"
              role="group"
              aria-label={dictionary.libraryPage.viewMode.toggleAria}
            >
              <button
                type="button"
                onClick={() => setView("grid")}
                className={`rounded-md p-2 transition-colors ${
                  view === "grid"
                    ? "bg-surface-container-high text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-primary"
                }`}
                aria-pressed={view === "grid"}
                aria-label={dictionary.libraryPage.viewMode.gridAria}
              >
                <LayoutGrid className="h-5 w-5" strokeWidth={2} aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={`rounded-md p-2 transition-colors ${
                  view === "list"
                    ? "bg-surface-container-high text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-primary"
                }`}
                aria-pressed={view === "list"}
                aria-label={dictionary.libraryPage.viewMode.listAria}
              >
                <List className="h-5 w-5" strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>
        }
      />

      <div className="glass-panel border-outline-variant/10 mb-8 flex flex-wrap items-center gap-4 rounded-xl border p-4">
        <label className="bg-surface-container-highest/30 text-on-surface font-label flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <span className="opacity-60">{dictionary.libraryPage.filters.language}</span>
          <select
            className="bg-transparent font-bold outline-none"
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
          >
            {langOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <label className="bg-surface-container-highest/30 text-on-surface font-label flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <span className="opacity-60">{dictionary.libraryPage.filters.status}</span>
          <select
            className="bg-transparent font-bold outline-none"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "learning" | "mastered")
            }
          >
            <option value="all">{dictionary.libraryPage.filters.statusAll}</option>
            <option value="learning">{dictionary.libraryPage.filters.statusLearning}</option>
            <option value="mastered">{dictionary.libraryPage.filters.statusMastered}</option>
          </select>
        </label>

        <label className="bg-surface-container-highest/30 text-on-surface font-label flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <span className="opacity-60">{dictionary.libraryPage.filters.sort}</span>
          <select
            className="bg-transparent font-bold outline-none"
            value={sort}
            onChange={(e) => setSort(e.target.value as "newest" | "oldest")}
          >
            <option value="newest">{dictionary.libraryPage.filters.sortNewest}</option>
            <option value="oldest">{dictionary.libraryPage.filters.sortOldest}</option>
          </select>
        </label>

        <div className="ml-auto flex gap-2">
          {/* New Entry
          <button
            type="button"
            className="text-on-primary bg-primary hover:brightness-110 flex items-center gap-2 rounded-lg px-6 py-2 font-bold transition-all"
          >
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            New Entry
          </button>
          */}
        </div>
      </div>

      {listError ? (
        <p className="text-error mb-4 text-sm" role="alert">
          {listError}
        </p>
      ) : null}

      {loading && !items.length ? (
        view === "grid" ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={`lib-sk-${i}`} className="group relative">
                <div className="relative w-full overflow-hidden rounded-xl bg-surface-container-low p-6 pr-12 text-left">
                  <div className="mb-4">
                    <Skeleton
                      className="mb-1 h-8 max-w-[min(100%,15rem)]"
                      aria-hidden
                    />
                    <Skeleton className="h-4 w-[72%] max-w-[11rem]" aria-hidden />
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1 flex justify-between gap-2">
                        <Skeleton className="h-2.5 w-14" aria-hidden />
                        <Skeleton className="h-2.5 w-8" aria-hidden />
                      </div>
                      <div className="bg-surface-container-highest h-1 w-full overflow-hidden rounded-full">
                        <Skeleton className="h-full w-[45%] rounded-full opacity-60" aria-hidden />
                      </div>
                    </div>
                    <div className="text-on-surface-variant flex items-center gap-2 text-xs">
                      <Skeleton className="h-4 w-4 shrink-0 rounded" aria-hidden />
                      <Skeleton className="h-3 w-28" aria-hidden />
                    </div>
                  </div>
                  <div className="shimmer-card pointer-events-none absolute inset-0" />
                </div>
                <div className="absolute top-4 right-4 z-[2]" aria-hidden>
                  <Skeleton className="h-6 w-6 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div
              className="border-outline-variant/15 text-on-surface-variant font-label hidden grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] gap-4 border-b px-4 py-2 pr-14 text-[10px] font-bold tracking-widest uppercase md:grid"
              aria-hidden
            >
              <span>{dictionary.libraryPage.listHeaders.word}</span>
              <span>{dictionary.libraryPage.listHeaders.mastery}</span>
              <span className="min-w-0">{dictionary.libraryPage.listHeaders.lastPracticed}</span>
            </div>
            <ul className="flex flex-col gap-2" aria-busy="true" aria-label={t("libraryPage.loading")}>
              {Array.from({ length: 10 }).map((_, i) => (
                <li key={`lib-list-sk-${i}`}>
                  <div className="group relative">
                    <div className="border-outline-variant/10 relative overflow-hidden rounded-xl border bg-surface-container-low px-4 py-3 pr-14 shadow-sm md:py-3.5">
                      <div className="relative z-[1] grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] md:items-center md:gap-4 md:pr-4">
                        <div className="min-w-0">
                          <Skeleton
                            className="mb-0.5 h-7 w-full max-w-md md:h-7"
                            aria-hidden
                          />
                          <Skeleton className="h-4 w-[85%] max-w-sm" aria-hidden />
                        </div>
                        <div className="md:pt-0">
                          <Skeleton
                            className="text-on-surface-variant mb-1 h-2.5 w-16 md:hidden"
                            aria-hidden
                          />
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="bg-surface-container-highest h-1 w-full overflow-hidden rounded-full">
                                <Skeleton
                                  className="h-full w-[55%] rounded-full opacity-60"
                                  aria-hidden
                                />
                              </div>
                            </div>
                            <Skeleton className="h-4 w-10 shrink-0" aria-hidden />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 md:justify-start">
                          <Skeleton className="h-4 w-4 shrink-0 rounded" aria-hidden />
                          <Skeleton className="h-3 min-w-0 flex-1 max-w-[10rem]" aria-hidden />
                        </div>
                      </div>
                      <div className="shimmer-card pointer-events-none absolute inset-0 opacity-40" />
                    </div>
                    <div className="absolute top-1/2 right-3 z-[2] -translate-y-1/2 md:right-4" aria-hidden>
                      <Skeleton className="h-6 w-6 rounded-lg" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="text-on-surface-variant flex items-center justify-center gap-2 py-4 text-sm">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
              <span>{t("libraryPage.loading")}</span>
            </div>
          </div>
        )
      ) : emptyLibrary ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="relative mb-8 h-64 w-64">
            <div className="bg-secondary/10 absolute inset-0 rounded-full blur-[100px]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt=""
              className="relative z-10 h-full w-full object-contain opacity-60 mix-blend-screen grayscale transition-all duration-700 hover:grayscale-0"
              src={EMPTY_ILLUSTRATION}
            />
          </div>
          <h3 className="font-headline text-on-surface mb-2 text-2xl font-black">
            {dictionary.libraryPage.empty.title}
          </h3>
          <p className="text-on-surface-variant mb-8 max-w-sm leading-relaxed">
            {dictionary.libraryPage.empty.description}
          </p>
        </div>
      ) : view === "grid" ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((entry, index) => {
            const bar = masteryVariant(entry.masteryScore);
            const checked = selectedIds.has(entry.id);
            return (
              <div key={entry.id} className="group relative">
                <button
                  type="button"
                  onClick={() => setSheetTrackedId(entry.id)}
                  className="hover:bg-surface-bright group-hover:-translate-y-1 relative w-full transform overflow-hidden rounded-xl bg-surface-container-low p-6 pr-12 text-left transition-all duration-300"
                  aria-label={t("libraryPage.aria.openDetail", {
                    term: entry.term || dictionary.common.dash,
                  })}
                >
                  <div className="mb-4">
                    <h3 className="text-on-surface mb-1 text-2xl font-black tracking-tight">
                      {entry.term || dictionary.common.dash}
                    </h3>
                    <p className="text-secondary font-medium italic">
                      {entry.gloss || dictionary.common.dash}
                    </p>
                  </div>
                  <div className="space-y-4">
                    <MasteryBar
                      mastery={entry.masteryScore}
                      variant={bar}
                      masteryLabel={dictionary.libraryPage.listHeaders.mastery}
                    />
                    <div className="text-on-surface-variant flex items-center gap-2 text-xs">
                      <Calendar className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                      <span>{formatLastPracticed(entry.lastReviewedAt)}</span>
                    </div>
                  </div>
                  <div className="shimmer-card pointer-events-none absolute inset-0" />
                </button>
                <div
                  className="absolute top-4 right-4 z-[2]"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <LibraryWordCheckbox
                    checked={checked}
                    onInputClick={(e) => handleCheckboxClick(e, index)}
                    onCheckedChange={(n) => handleCheckboxChange(entry.id, index, n)}
                    ariaLabel={t("libraryPage.aria.selectCheckbox", {
                      term: entry.term || dictionary.common.dash,
                    })}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div
            className="border-outline-variant/15 text-on-surface-variant font-label hidden grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] gap-4 border-b px-4 py-2 pr-14 text-[10px] font-bold tracking-widest uppercase md:grid"
            role="row"
          >
            <span>{dictionary.libraryPage.listHeaders.word}</span>
            <span>{dictionary.libraryPage.listHeaders.mastery}</span>
            <span className="min-w-0">{dictionary.libraryPage.listHeaders.lastPracticed}</span>
          </div>

          <ul className="flex flex-col gap-2" aria-label={dictionary.libraryPage.wordListAria}>
            {items.map((entry, index) => {
              const bar = masteryVariant(entry.masteryScore);
              const checked = selectedIds.has(entry.id);
              return (
                <li key={entry.id}>
                  <div className="group relative">
                    <button
                      type="button"
                      onClick={() => setSheetTrackedId(entry.id)}
                      className="border-outline-variant/10 hover:bg-surface-bright hover:border-outline-variant/25 relative w-full overflow-hidden rounded-xl border bg-surface-container-low px-4 py-3 pr-14 text-left shadow-sm transition-colors md:py-3.5"
                      aria-label={t("libraryPage.aria.openDetail", {
                        term: entry.term || dictionary.common.dash,
                      })}
                    >
                      <div className="relative z-[1] grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] md:items-center md:gap-4 md:pr-4">
                        <div className="min-w-0">
                          <h3 className="text-on-surface font-headline text-lg font-black tracking-tight md:text-xl">
                            {entry.term}
                          </h3>
                          <p className="text-secondary mt-0.5 text-sm font-medium italic">
                            {entry.gloss || dictionary.common.dash}
                          </p>
                        </div>

                        <div className="md:pt-0">
                          <p className="text-on-surface-variant font-label mb-1 text-[10px] font-bold tracking-widest uppercase md:hidden">
                            {dictionary.libraryPage.listHeaders.mastery}
                          </p>
                          <MasteryBarCompact mastery={entry.masteryScore} variant={bar} />
                        </div>

                        <div className="text-on-surface-variant flex items-center gap-2 text-xs md:justify-start">
                          <Calendar
                            className="text-on-surface-variant/80 h-4 w-4 shrink-0"
                            strokeWidth={2}
                            aria-hidden
                          />
                          <span className="min-w-0 leading-snug">
                            {formatLastPracticed(entry.lastReviewedAt)}
                          </span>
                        </div>
                      </div>
                      <div className="shimmer-card pointer-events-none absolute inset-0 opacity-40" />
                    </button>
                    <div
                      className="absolute top-1/2 right-3 z-[2] -translate-y-1/2 md:right-4"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <LibraryWordCheckbox
                        checked={checked}
                        onInputClick={(e) => handleCheckboxClick(e, index)}
                        onCheckedChange={(n) =>
                          handleCheckboxChange(entry.id, index, n)
                        }
                        ariaLabel={t("libraryPage.aria.selectCheckbox", {
                          term: entry.term || dictionary.common.dash,
                        })}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!emptyLibrary && hasMore ? (
        <div ref={sentinelRef} className="py-8" aria-hidden />
      ) : null}
      {loadingMore ? (
        <div className="text-on-surface-variant flex justify-center gap-2 py-4 text-sm">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          {t("libraryPage.loadingMore")}
        </div>
      ) : null}

      {selectedIds.size > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-8 z-40 flex justify-center px-4">
          <div
            className="text-on-primary bg-primary pointer-events-auto flex flex-wrap items-center justify-center gap-4 rounded-full px-6 py-4 shadow-2xl shadow-black/50 sm:gap-6 sm:px-8"
            role="toolbar"
            aria-label={dictionary.libraryPage.batch.toolbarAria}
          >
            <div className="border-on-primary/20 flex items-center gap-2 border-r border-dashed pr-4 sm:gap-3 sm:pr-6">
              <span className="text-lg font-black">{selectedIds.size}</span>
              <span className="font-label text-xs font-bold tracking-widest uppercase">
                {dictionary.libraryPage.batch.selected}
              </span>
            </div>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void runBatch("mastered")}
              className="hover:scale-105 flex items-center gap-2 rounded-full px-2 py-1 text-sm font-bold transition-transform disabled:opacity-60"
            >
              <BadgeCheck className="h-5 w-5" strokeWidth={2} aria-hidden />
              {dictionary.libraryPage.batch.markMastered}
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => void runBatch("learning")}
              className="hover:scale-105 flex items-center gap-2 rounded-full px-2 py-1 text-sm font-bold transition-transform disabled:opacity-60"
            >
              <FolderOpen className="h-5 w-5" strokeWidth={2} aria-hidden />
              {dictionary.libraryPage.batch.markLearning}
            </button>
          </div>
        </div>
      ) : null}

      <LibraryEntrySheet
        open={sheetTrackedId !== null}
        trackedEntryId={sheetTrackedId}
        onClose={() => setSheetTrackedId(null)}
      />
    </div>
  );
}
