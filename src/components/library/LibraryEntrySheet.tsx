"use client";

import { useAppChrome } from "@/components/providers/AppChromeProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import {
  getLibraryEntryDetail,
  getWordAnalysisDetail,
  patchLibraryEntriesBatch,
  trackCommunityWord,
} from "@/lib/client-api";
import type { Dictionary } from "@/lib/i18n/types";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { queryKeys } from "@/lib/query-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type TransitionEvent,
} from "react";

const PANEL_TRANSITION_MS = 320;

type Props = {
  open: boolean;
  onClose: () => void;
  /** Kütüphane satırı (`translate_user_tracked_words.id`) */
  trackedEntryId?: string | null;
  /** Doğrudan analiz (`translate_word_analyses` v0); kütüphane dışı (ör. trend kartları) */
  wordAnalysisId?: string | null;
};

type LibraryEntryLabels = Dictionary["libraryEntrySheet"];

type TrackingInfo = {
  isTracking: boolean;
  trackedEntryId: string | null;
  trackStatus: "learning" | "mastered" | null;
  /** Yalnızca `wordAnalysisId` akışında; topluluk POST ile eklenebilir kelime mi */
  canTrack: boolean;
};

/** Uzantı sidepanel (`sidepanel.css` .section-title + .content-block) ile aynı dil */
function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-[0.8125rem] font-bold tracking-tight text-zinc-100">
      <span
        className="h-4 w-[3px] shrink-0 rounded-sm bg-emerald-400"
        aria-hidden
      />
      {children}
    </h3>
  );
}

function SectionBody({ children }: { children: ReactNode }) {
  return (
    <div className="ml-px border-l border-zinc-800 pl-[11px]">{children}</div>
  );
}

const SECTION_PAD = "px-4 py-[14px]";

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className={SECTION_PAD}>
      <SectionTitle>{title}</SectionTitle>
      <SectionBody>
        <ul className="list-inside list-disc space-y-1.5 text-sm leading-[1.55] text-zinc-100 marker:text-emerald-400/90">
          {items.map((x) => (
            <li key={x} className="pl-0.5">
              {x}
            </li>
          ))}
        </ul>
      </SectionBody>
    </div>
  );
}

function ParagraphBlock({
  title,
  body,
  bodyClass = "text-sm text-zinc-100",
}: {
  title: string;
  body: string;
  bodyClass?: string;
}) {
  const t = body.trim();
  if (!t) return null;
  return (
    <div className={SECTION_PAD}>
      <SectionTitle>{title}</SectionTitle>
      <SectionBody>
        <p className={`leading-relaxed ${bodyClass}`}>{t}</p>
      </SectionBody>
    </div>
  );
}

function ExamplesBlock({
  examples,
  title,
}: {
  examples: { source: string; target: string }[];
  title: string;
}) {
  if (!examples.length) return null;
  return (
    <div className={SECTION_PAD}>
      <SectionTitle>{title}</SectionTitle>
      <SectionBody>
        <ul className="space-y-0">
          {examples.map((ex, i) => (
            <li
              key={`${ex.source}-${i}`}
              className="border-dashed border-zinc-800/80 py-3 first:pt-0 last:border-b-0 last:pb-0 [&:not(:last-child)]:border-b"
            >
              <p className="text-sm leading-relaxed font-semibold text-zinc-100">
                {ex.source}
              </p>
              {ex.target.trim() ? (
                <p className="mt-1.5 text-[12px] leading-[1.45] text-zinc-400">
                  {ex.target}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </SectionBody>
    </div>
  );
}

function renderWordAnalysis(r: LearnerAnalysisJson, L: LibraryEntryLabels) {
  const a = r.analysis;

  return (
    <>
      <ParagraphBlock title={L.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={L.sectionGrammar} body={a.grammar} />
      <ListBlock title={L.sectionSynonyms} items={a.synonyms} />
      <ListBlock title={L.sectionAntonyms} items={a.antonyms} />
      <ListBlock title={L.sectionCollocations} items={a.collocations} />
      <ExamplesBlock examples={r.examples} title={L.sectionExamples} />
    </>
  );
}

function renderSentenceOrMultiple(r: LearnerAnalysisJson, L: LibraryEntryLabels) {
  const a = r.analysis;
  const trans =
    r.translation.trim().length > 0 ? (
      <ParagraphBlock
        title={L.sectionTranslation}
        body={r.translation.trim()}
        bodyClass="text-[1.0625rem] font-semibold leading-snug text-zinc-100"
      />
    ) : null;
  return (
    <>
      {trans}
      <ParagraphBlock title={L.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={L.sectionGrammar} body={a.grammar} />
      <ExamplesBlock examples={r.examples} title={L.sectionExamples} />
    </>
  );
}

export function LibraryEntrySheet({
  open,
  onClose,
  trackedEntryId = null,
  wordAnalysisId = null,
}: Props) {
  const { t, dictionary } = useI18n();
  const { setSuppressTopBarSearch } = useAppChrome();
  const queryClient = useQueryClient();
  const L = dictionary.libraryEntrySheet;
  const W = dictionary.communityPage.wordOfDay;
  const [trackError, setTrackError] = useState<string | null>(null);
  const [expertError, setExpertError] = useState<string | null>(null);

  /** Kapama animasyonu bitene kadar DOM'da tutulur */
  const [mounted, setMounted] = useState(open);
  const [entering, setEntering] = useState(false);
  const closeWithoutMotionRef = useRef(false);
  const isReducedMotionRef = useRef(false);

  const detailQueryKey = useMemo(
    () =>
      wordAnalysisId
        ? queryKeys.wordAnalysisDetail(wordAnalysisId)
        : trackedEntryId
          ? queryKeys.libraryEntryDetail(trackedEntryId)
          : null,
    [trackedEntryId, wordAnalysisId],
  );

  const detailQuery = useQuery({
    queryKey: detailQueryKey ?? ["library-entry-sheet-empty"],
    enabled: open && detailQueryKey !== null,
    queryFn: async () => {
      if (wordAnalysisId) {
        const detail = await getWordAnalysisDetail(wordAnalysisId);
        return {
          analysis: detail.analysis,
          trackingInfo: {
            isTracking: detail.isTracking,
            trackedEntryId: detail.trackedEntryId,
            trackStatus: detail.trackStatus,
            canTrack: detail.canTrack,
          } satisfies TrackingInfo,
        };
      }
      if (!trackedEntryId) {
        throw new Error(t("libraryEntrySheet.errors.loadFailed"));
      }
      const detail = await getLibraryEntryDetail(trackedEntryId);
      return {
        analysis: detail.analysis,
        trackingInfo: {
          isTracking: true,
          trackedEntryId: detail.tracked.id,
          trackStatus: detail.tracked.status,
          canTrack: false,
        } satisfies TrackingInfo,
      };
    },
  });

  const loading = detailQuery.isPending;
  const error =
    detailQuery.isError && detailQuery.error
      ? detailQuery.error.message || t("libraryEntrySheet.errors.loadFailed")
      : null;
  const analysis = detailQuery.data?.analysis ?? null;
  const trackingInfo = detailQuery.data?.trackingInfo ?? null;

  const trackWordMutation = useMutation({
    mutationFn: (analysisId: string) => trackCommunityWord(analysisId),
    onSuccess: (data) => {
      setTrackError(null);
      if (!detailQueryKey) return;
      queryClient.setQueryData<{
        analysis: LearnerAnalysisJson;
        trackingInfo: TrackingInfo | null;
      }>(detailQueryKey, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          trackingInfo: {
            isTracking: true,
            trackedEntryId: data.trackedEntryId,
            trackStatus: data.trackStatus,
            canTrack: true,
          },
        };
      });
      void queryClient.invalidateQueries({ queryKey: ["library-entries"] });
      void queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setTrackError(
        err instanceof Error ? err.message : t("libraryEntrySheet.errors.network"),
      );
    },
  });

  const markExpertMutation = useMutation({
    mutationFn: (entryId: string) =>
      patchLibraryEntriesBatch({
        ids: [entryId],
        action: "mastered",
      }),
    onSuccess: () => {
      setExpertError(null);
      if (!detailQueryKey) return;
      queryClient.setQueryData<{
        analysis: LearnerAnalysisJson;
        trackingInfo: TrackingInfo | null;
      }>(detailQueryKey, (prev) => {
        if (!prev?.trackingInfo) return prev;
        return {
          ...prev,
          trackingInfo: { ...prev.trackingInfo, trackStatus: "mastered" },
        };
      });
      void queryClient.invalidateQueries({ queryKey: ["library-entries"] });
      void queryClient.invalidateQueries({ queryKey: ["community"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setExpertError(err instanceof Error ? err.message : W.markExpertError);
    },
  });

  const trackBusy = trackWordMutation.isPending;
  const expertBusy = markExpertMutation.isPending;
  const onTrackWord = useCallback(() => {
    if (!wordAnalysisId || !trackingInfo?.canTrack || trackingInfo.isTracking) return;
    setTrackError(null);
    void trackWordMutation.mutateAsync(wordAnalysisId);
  }, [wordAnalysisId, trackingInfo, trackWordMutation]);
  const onMarkExpert = useCallback(() => {
    const entryId = trackingInfo?.trackedEntryId;
    if (
      !entryId ||
      trackingInfo.trackStatus !== "learning" ||
      !trackingInfo.isTracking
    ) {
      return;
    }
    setExpertError(null);
    void markExpertMutation.mutateAsync(entryId);
  }, [trackingInfo, markExpertMutation]);

  const shouldShowPanel = open || entering;

  useEffect(() => {
    if (!open) return;
    closeWithoutMotionRef.current = false;
    isReducedMotionRef.current =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!mounted) {
      requestAnimationFrame(() => setMounted(true));
    }
  }, [open, mounted]);

  useEffect(() => {
    if (!open || !mounted) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      requestAnimationFrame(() => setEntering(true));
      return;
    }
    let cancelled = false;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled) setEntering(true);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!open) {
      setSuppressTopBarSearch(false);
      return;
    }
    const showUntrackedWordChrome =
      Boolean(wordAnalysisId) &&
      trackingInfo !== null &&
      trackingInfo.canTrack &&
      !trackingInfo.isTracking;
    setSuppressTopBarSearch(showUntrackedWordChrome);
    return () => setSuppressTopBarSearch(false);
  }, [open, wordAnalysisId, analysis, trackingInfo, setSuppressTopBarSearch]);

  useEffect(() => {
    if (!open && !mounted) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, mounted, onClose]);

  useEffect(() => {
    if (!open && !mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, mounted]);

  function finishCloseFromTransition() {
    if (closeWithoutMotionRef.current) return;
    setMounted(false);
  }

  useEffect(() => {
    if (open || !mounted) return;
    if (isReducedMotionRef.current) {
      closeWithoutMotionRef.current = true;
      requestAnimationFrame(() => setMounted(false));
      return;
    }
    requestAnimationFrame(() => setEntering(false));
    const id = window.setTimeout(finishCloseFromTransition, PANEL_TRANSITION_MS + 100);
    return () => window.clearTimeout(id);
  }, [open, mounted]);

  function handleAsideTransitionEnd(e: TransitionEvent<HTMLElement>) {
    if (e.target !== e.currentTarget) return;
    const p = e.propertyName;
    if (p !== "transform" && p !== "-webkit-transform") return;
    if (entering || open) return;
    finishCloseFromTransition();
  }

  if (!open && !mounted) return null;

  const badgeLabel =
    analysis && analysis.sourceLanguageName && analysis.targetLanguageName
      ? `${analysis.sourceLanguageName} → ${analysis.targetLanguageName}`
      : "…";

  const backdropClass = entering ? "opacity-100" : "opacity-0";
  const backdropPointerClass =
    shouldShowPanel ? "pointer-events-auto" : "pointer-events-none";
  const panelClass = shouldShowPanel ? "translate-x-0" : "translate-x-full";

  return (
    <div
      className={`fixed inset-0 z-[100] flex justify-end ${shouldShowPanel ? "pointer-events-auto" : "pointer-events-none"}`}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity ease-out ${backdropClass} ${backdropPointerClass}`}
        style={{
          transitionDuration: `${PANEL_TRANSITION_MS}ms`,
        }}
        aria-label={dictionary.libraryEntrySheet.closePanelAria}
        onClick={onClose}
      />
      <aside
        className={`relative z-[101] flex h-full max-h-[100dvh] w-full min-w-0 max-w-full flex-col border-l border-zinc-800 bg-[#0a0a0a] transition-transform ease-out motion-reduce:transition-none sm:max-w-xl ${shouldShowPanel ? "pointer-events-auto" : "pointer-events-none"} ${panelClass}`}
        style={{
          transitionDuration: `${PANEL_TRANSITION_MS}ms`,
        }}
        onTransitionEnd={handleAsideTransitionEnd}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-zinc-800 bg-[#0a0a0a]/95 px-6 py-4 backdrop-blur-sm">
          <h1 className="m-0 min-w-0 flex-1 text-lg font-bold tracking-tight text-zinc-100">
            {L.pageTitle}
          </h1>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-[10px] p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            aria-label={dictionary.libraryEntrySheet.closeButtonAria}
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {loading ? (
            <p className="text-sm text-zinc-500">{L.loadingStatus}</p>
          ) : error ? (
            <p className="text-error text-sm">{error}</p>
          ) : analysis ? (
            <>
              {trackingInfo ? (
                <div className="mb-5 flex flex-wrap items-center gap-3">
                  {wordAnalysisId &&
                  trackingInfo.canTrack &&
                  !trackingInfo.isTracking ? (
                    <button
                      type="button"
                      disabled={trackBusy}
                      onClick={() => void onTrackWord()}
                      className="from-primary to-primary-fixed-dim text-on-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-4 py-3 text-sm font-bold transition-transform hover:scale-[1.02] disabled:opacity-60 sm:w-auto"
                    >
                      <Plus className="h-4 w-4 shrink-0" aria-hidden strokeWidth={2.5} />
                      {trackBusy ? W.addBusy : W.trackWord}
                    </button>
                  ) : null}
                  {trackingInfo.isTracking &&
                  trackingInfo.trackStatus === "learning" &&
                  trackingInfo.trackedEntryId ? (
                    <button
                      type="button"
                      disabled={expertBusy}
                      onClick={() => void onMarkExpert()}
                      className="border-zinc-700 bg-zinc-800/80 text-zinc-100 hover:bg-zinc-800 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors disabled:opacity-60 sm:w-auto"
                    >
                      <Star className="h-4 w-4 shrink-0" aria-hidden strokeWidth={2.25} />
                      {expertBusy ? W.markExpertBusy : W.markExpert}
                    </button>
                  ) : null}
                  {trackingInfo.isTracking &&
                  trackingInfo.trackStatus === "mastered" ? (
                    <span className="text-emerald-400/90 text-sm font-semibold">
                      {W.markExpertDone}
                    </span>
                  ) : null}
                  {trackError ? (
                    <span className="text-error w-full text-sm">{trackError}</span>
                  ) : null}
                  {expertError ? (
                    <span className="text-error w-full text-sm">{expertError}</span>
                  ) : null}
                </div>
              ) : null}
              <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#0a0a0a] shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
                <span
                  className="mx-4 mt-3 mb-1 inline-flex items-center rounded-full bg-emerald-400/15 px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-emerald-400"
                  title={L.badgeTitle}
                >
                  {badgeLabel}
                </span>
                <div className="divide-y divide-zinc-800">
                  <div className={SECTION_PAD}>
                    <SectionTitle>{L.sectionSelection}</SectionTitle>
                    <SectionBody>
                      <p className="text-[0.9375rem] font-semibold text-zinc-100">
                        <span>{analysis.original}</span>
                        {analysis.inputType === "word" &&
                        analysis.sourcePronunciation.trim().length > 0 ? (
                          <span className="ml-2 inline font-serif text-[0.9em] font-normal tracking-wide text-zinc-400/80">
                            {analysis.sourcePronunciation.trim()}
                          </span>
                        ) : null}
                      </p>
                    </SectionBody>
                  </div>
                  {analysis.inputType === "word" &&
                  analysis.translation.trim().length > 0 ? (
                    <div className={SECTION_PAD}>
                      <SectionTitle>{L.quickGlossTitle}</SectionTitle>
                      <SectionBody>
                        <p className="text-sm font-medium leading-relaxed text-zinc-400">
                          {analysis.translation.trim()}
                        </p>
                      </SectionBody>
                    </div>
                  ) : null}
                  {analysis.inputType === "word"
                    ? renderWordAnalysis(analysis, L)
                    : renderSentenceOrMultiple(analysis, L)}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-500">{t("libraryEntrySheet.noData")}</p>
          )}
        </div>
      </aside>
    </div>
  );
}
