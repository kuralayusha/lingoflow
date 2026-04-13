"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { DEFAULT_EXTENSION_UI } from "@/lib/extension-ui";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Props = {
  open: boolean;
  trackedEntryId: string | null;
  onClose: () => void;
};

const ui = DEFAULT_EXTENSION_UI;

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="border-outline-variant/10 space-y-3 border-b pb-6 last:border-0 last:pb-0">
      <h3 className="text-primary/90 font-label text-[10px] font-bold tracking-[0.2em] uppercase">
        {title}
      </h3>
      <ul className="text-on-surface-variant list-inside list-disc space-y-1.5 text-sm leading-relaxed marker:text-tertiary/80">
        {items.map((x) => (
          <li key={x} className="pl-0.5">
            {x}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ParagraphBlock({
  title,
  body,
  bodyClass = "text-on-surface-variant",
}: {
  title: string;
  body: string;
  bodyClass?: string;
}) {
  const t = body.trim();
  if (!t) return null;
  return (
    <section className="border-outline-variant/10 space-y-3 border-b pb-6 last:border-0 last:pb-0">
      <h3 className="text-primary/90 font-label text-[10px] font-bold tracking-[0.2em] uppercase">
        {title}
      </h3>
      <p className={`text-sm leading-relaxed ${bodyClass}`}>{t}</p>
    </section>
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
    <section className="border-outline-variant/10 space-y-3 border-b pb-6 last:border-0 last:pb-0">
      <h3 className="text-primary/90 font-label text-[10px] font-bold tracking-[0.2em] uppercase">
        {title}
      </h3>
      <ul className="space-y-4">
        {examples.map((ex, i) => (
          <li
            key={`${ex.source}-${i}`}
            className="border-outline-variant/15 bg-surface-container-high/40 rounded-xl border p-4"
          >
            <p className="text-on-surface text-sm leading-relaxed">{ex.source}</p>
            {ex.target.trim() ? (
              <p className="text-on-surface-variant mt-2 border-outline-variant/10 border-t pt-2 text-sm italic">
                {ex.target}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function renderWordAnalysis(r: LearnerAnalysisJson) {
  const a = r.analysis;
  const transSmall =
    r.translation.trim().length > 0 ? (
      <ParagraphBlock
        title={ui.quickGlossTitle}
        body={r.translation}
        bodyClass="text-on-surface text-sm font-medium"
      />
    ) : null;
  const pron =
    r.sourcePronunciation.trim().length > 0 ? (
      <ParagraphBlock
        title={ui.sectionPronunciation}
        body={r.sourcePronunciation.trim()}
        bodyClass="text-on-surface-variant font-serif text-sm tracking-wide"
      />
    ) : null;

  return (
    <>
      <ParagraphBlock title={ui.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={ui.sectionGrammar} body={a.grammar} />
      <ListBlock title={ui.sectionSynonyms} items={a.synonyms} />
      <ListBlock title={ui.sectionAntonyms} items={a.antonyms} />
      <ListBlock title={ui.sectionCollocations} items={a.collocations} />
      <ExamplesBlock examples={r.examples} title={ui.sectionExamples} />
      {transSmall}
      {pron}
    </>
  );
}

function renderSentenceOrMultiple(r: LearnerAnalysisJson) {
  const a = r.analysis;
  const trans =
    r.translation.trim().length > 0 ? (
      <ParagraphBlock
        title={ui.sectionTranslation}
        body={r.translation.trim()}
        bodyClass="text-on-surface text-sm font-medium"
      />
    ) : null;
  return (
    <>
      {trans}
      <ParagraphBlock title={ui.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={ui.sectionGrammar} body={a.grammar} />
      <ExamplesBlock examples={r.examples} title={ui.sectionExamples} />
    </>
  );
}

export function LibraryEntrySheet({ open, trackedEntryId, onClose }: Props) {
  const { t, dictionary } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<LearnerAnalysisJson | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    setAnalysis(null);
    try {
      const res = await fetch(`/api/library/entries/${encodeURIComponent(id)}`, {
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
  }, [t]);

  useEffect(() => {
    if (!open || !trackedEntryId) {
      setAnalysis(null);
      setError(null);
      setLoading(false);
      return;
    }
    void load(trackedEntryId);
  }, [open, trackedEntryId, load]);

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

  const titleText = analysis?.original ?? "…";

  return (
    <div className="fixed inset-0 z-[100] flex justify-end" role="dialog" aria-modal="true">
      <button
        type="button"
        className="absolute inset-0 bg-[#060e20]/70 backdrop-blur-sm transition-opacity"
        aria-label={dictionary.libraryEntrySheet.closePanelAria}
        onClick={onClose}
      />
      <aside
        className="border-outline-variant/15 relative z-[101] flex h-full w-full max-w-lg flex-col border-l bg-[#0b1326]/95 shadow-[0_0_64px_rgba(210,187,255,0.08)] backdrop-blur-xl sm:max-w-xl"
      >
        <div className="from-secondary/8 border-outline-variant/10 sticky top-0 z-10 flex items-start justify-between gap-4 border-b bg-gradient-to-b to-transparent px-6 py-5">
          <div className="min-w-0">
            <p className="text-on-surface-variant font-label mb-1 text-[10px] font-bold tracking-widest uppercase">
              {ui.pageTitle}
            </p>
            <h2 className="font-headline text-on-surface truncate text-2xl font-black tracking-tighter">
              {titleText}
            </h2>
            <span
              className="border-secondary/25 bg-secondary/10 text-secondary mt-3 inline-block rounded-full border px-3 py-1 text-[10px] font-bold tracking-wide"
              title={ui.badgeTitle}
            >
              {badgeLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface shrink-0 rounded-xl p-2 transition-colors"
            aria-label={dictionary.libraryEntrySheet.closeButtonAria}
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {loading ? (
            <p className="text-on-surface-variant text-sm">{ui.loadingStatus}</p>
          ) : error ? (
            <p className="text-error text-sm">{error}</p>
          ) : analysis ? (
            <>
              <div className="glass-card border-outline-variant/10 mb-6 rounded-2xl border p-5">
                <h3 className="text-primary/90 font-label mb-3 text-[10px] font-bold tracking-[0.2em] uppercase">
                  {ui.sectionSelection}
                </h3>
                <p className="text-on-surface font-medium">{analysis.original}</p>
              </div>
              <div className="space-y-6">
                {analysis.inputType === "word"
                  ? renderWordAnalysis(analysis)
                  : renderSentenceOrMultiple(analysis)}
              </div>
            </>
          ) : (
            <p className="text-on-surface-variant text-sm">{t("libraryEntrySheet.noData")}</p>
          )}
        </div>
      </aside>
    </div>
  );
}
