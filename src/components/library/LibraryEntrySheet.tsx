"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import type { Dictionary } from "@/lib/i18n/types";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  /** Kütüphane satırı (`translate_user_tracked_words.id`) */
  trackedEntryId?: string | null;
  /** Doğrudan analiz (`translate_word_analyses` v0); kütüphane dışı (ör. trend kartları) */
  wordAnalysisId?: string | null;
};

type LibraryEntryLabels = Dictionary["libraryEntrySheet"];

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
  const transSmall =
    r.translation.trim().length > 0 ? (
      <ParagraphBlock
        title={L.quickGlossTitle}
        body={r.translation}
        bodyClass="text-sm font-medium text-zinc-400"
      />
    ) : null;
  const pron =
    r.sourcePronunciation.trim().length > 0 ? (
      <ParagraphBlock
        title={L.sectionPronunciation}
        body={r.sourcePronunciation.trim()}
        bodyClass="font-serif text-sm tracking-wide text-zinc-400"
      />
    ) : null;

  return (
    <>
      <ParagraphBlock title={L.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={L.sectionGrammar} body={a.grammar} />
      <ListBlock title={L.sectionSynonyms} items={a.synonyms} />
      <ListBlock title={L.sectionAntonyms} items={a.antonyms} />
      <ListBlock title={L.sectionCollocations} items={a.collocations} />
      <ExamplesBlock examples={r.examples} title={L.sectionExamples} />
      {transSmall}
      {pron}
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
  const L = dictionary.libraryEntrySheet;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<LearnerAnalysisJson | null>(null);

  const load = useCallback(
    async (opts: { trackedId: string | null; analysisId: string | null }) => {
      const { trackedId, analysisId } = opts;
      const url = analysisId
        ? `/api/word-analyses/${encodeURIComponent(analysisId)}`
        : trackedId
          ? `/api/library/entries/${encodeURIComponent(trackedId)}`
          : null;
      if (!url) return;

      setLoading(true);
      setError(null);
      setAnalysis(null);
      try {
        const res = await fetch(url, {
          credentials: "include",
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          data?: { analysis: LearnerAnalysisJson };
        };
        if (!res.ok || !json.ok || !json.data?.analysis) {
          setError(json.error ?? t("libraryEntrySheet.errors.loadFailed"));
          return;
        }
        setAnalysis(json.data.analysis);
      } catch {
        setError(t("libraryEntrySheet.errors.network"));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    if (!open) {
      setAnalysis(null);
      setError(null);
      setLoading(false);
      return;
    }
    if (wordAnalysisId) {
      void load({ trackedId: null, analysisId: wordAnalysisId });
      return;
    }
    if (trackedEntryId) {
      void load({ trackedId: trackedEntryId, analysisId: null });
      return;
    }
    setAnalysis(null);
    setError(null);
    setLoading(false);
  }, [open, trackedEntryId, wordAnalysisId, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const badgeLabel =
    analysis && analysis.sourceLanguageName && analysis.targetLanguageName
      ? `${analysis.sourceLanguageName} → ${analysis.targetLanguageName}`
      : "…";

  return (
    <div className="fixed inset-0 z-[100] flex justify-end" role="dialog" aria-modal="true">
      <button
        type="button"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        aria-label={dictionary.libraryEntrySheet.closePanelAria}
        onClick={onClose}
      />
      <aside className="relative z-[101] flex h-full w-full max-w-lg flex-col border-l border-zinc-800 bg-[#0a0a0a] sm:max-w-xl">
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
                      {analysis.original}
                    </p>
                  </SectionBody>
                </div>
                {analysis.inputType === "word"
                  ? renderWordAnalysis(analysis, L)
                  : renderSentenceOrMultiple(analysis, L)}
              </div>
            </div>
          ) : (
            <p className="text-sm text-zinc-500">{t("libraryEntrySheet.noData")}</p>
          )}
        </div>
      </aside>
    </div>
  );
}
