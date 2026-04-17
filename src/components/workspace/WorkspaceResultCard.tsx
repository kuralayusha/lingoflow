"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import type { Dictionary } from "@/lib/i18n/types";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { Loader2, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

const SECTION_PAD = "px-4 py-[14px]";

type L = Dictionary["libraryEntrySheet"];
type W = Dictionary["workspacePage"];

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

function ListBlock({ title, items }: { title: string; items: string[] }) {
  const clean = items.map((x) => String(x).trim()).filter((x) => x.length > 0);
  if (!clean.length) return null;
  return (
    <div className={SECTION_PAD}>
      <SectionTitle>{title}</SectionTitle>
      <SectionBody>
        <ul className="list-inside list-disc space-y-1.5 text-sm leading-[1.55] text-zinc-100 marker:text-emerald-400/90">
          {clean.map((x) => (
            <li key={x} className="pl-0.5">
              {x}
            </li>
          ))}
        </ul>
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
              <p className="text-sm font-semibold leading-relaxed text-zinc-100">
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

function analysisHasContent(a: LearnerAnalysisJson["analysis"]): boolean {
  return (
    a.meaning.trim().length > 0 ||
    a.grammar.trim().length > 0 ||
    a.breakdown.parts.length > 0 ||
    a.variation.trim().length > 0 ||
    a.synonyms.length > 0 ||
    a.collocations.length > 0 ||
    a.antonyms.length > 0
  );
}

function renderWordAnalysis(r: LearnerAnalysisJson, L: L) {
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

function BreakdownBlock({ r, W }: { r: LearnerAnalysisJson; W: W }) {
  const parts = r.analysis.breakdown.parts;
  if (!parts.length) return null;
  return (
    <div className={SECTION_PAD}>
      <SectionTitle>{W.sectionBreakdown}</SectionTitle>
      <SectionBody>
        <ul className="space-y-3">
          {parts.map((p, i) => (
            <li
              key={`${p.span}-${i}`}
              className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-3 py-2.5 text-sm"
            >
              <p className="font-semibold text-zinc-100">{p.span}</p>
              {p.label.trim() ? (
                <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-emerald-400/90">
                  {p.label}
                </p>
              ) : null}
              {p.segmentTranslation.trim() ? (
                <p className="mt-1 text-sm text-zinc-300">{p.segmentTranslation}</p>
              ) : null}
              {p.gloss.trim() ? (
                <p className="mt-1.5 text-[12px] leading-snug text-zinc-500">
                  {p.gloss}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </SectionBody>
    </div>
  );
}

function renderSentence(r: LearnerAnalysisJson, L: L, W: W) {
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
      <BreakdownBlock r={r} W={W} />
      <ParagraphBlock title={L.sectionMeaning} body={a.meaning} />
      <ParagraphBlock title={L.sectionGrammar} body={a.grammar} />
      <ParagraphBlock title={W.sectionVariation} body={a.variation} />
      <ExamplesBlock examples={r.examples} title={L.sectionExamples} />
    </>
  );
}

function renderMultiple(r: LearnerAnalysisJson, L: L, W: W) {
  const a = r.analysis;
  const trans =
    r.translation.trim().length > 0 ? (
      <ParagraphBlock
        title={L.sectionTranslation}
        body={r.translation.trim()}
        bodyClass="text-[1.0625rem] font-semibold leading-snug text-zinc-100"
      />
    ) : null;

  const extra =
    analysisHasContent(a) || r.examples.length > 0 ? (
      <>
        <ParagraphBlock title={L.sectionMeaning} body={a.meaning} />
        <ParagraphBlock title={L.sectionGrammar} body={a.grammar} />
        <BreakdownBlock r={r} W={W} />
        <ParagraphBlock title={W.sectionVariation} body={a.variation} />
        <ListBlock title={L.sectionSynonyms} items={a.synonyms} />
        <ListBlock title={L.sectionCollocations} items={a.collocations} />
        <ListBlock title={L.sectionAntonyms} items={a.antonyms} />
        <ExamplesBlock examples={r.examples} title={L.sectionExamples} />
      </>
    ) : null;

  return (
    <>
      {trans}
      {extra}
    </>
  );
}

export type WorkspaceResultItem = {
  id: string;
  sourceText: string;
  targetLangCode: string;
  status: "loading" | "done" | "error";
  data?: LearnerAnalysisJson;
  fromCache?: boolean;
  error?: string;
};

type Props = {
  item: WorkspaceResultItem;
  onRefresh?: (item: WorkspaceResultItem) => void;
};

export function WorkspaceResultCard({ item, onRefresh }: Props) {
  const { dictionary } = useI18n();
  const L = dictionary.libraryEntrySheet;
  const W = dictionary.workspacePage;

  const badgeLabel =
    item.status === "done" && item.data
      ? `${item.data.sourceLanguageName} → ${item.data.targetLanguageName}`
      : "…";

  const preview =
    item.sourceText.length > 160
      ? `${item.sourceText.slice(0, 160)}…`
      : item.sourceText;

  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-zinc-800/70 bg-[#0a0a0a]/80 shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 px-4 py-3">
        <span
          className="inline-flex max-w-full items-center rounded-full bg-emerald-400/15 px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-emerald-400"
          title={L.badgeTitle}
        >
          {badgeLabel}
        </span>
        {item.status === "done" && item.fromCache ? (
          <span className="text-[11px] font-medium text-zinc-500">
            {W.fromCache}
          </span>
        ) : null}
        {item.status === "done" && item.fromCache && onRefresh ? (
          <button
            type="button"
            onClick={() => onRefresh(item)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/90 bg-zinc-900/60 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition-colors hover:border-zinc-600 hover:bg-zinc-800 hover:text-zinc-100"
            title={W.refreshAnalyzeTitle}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            {W.refreshAnalyze}
          </button>
        ) : null}
      </div>

      <div className="border-b border-zinc-800/80 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          {L.sectionSelection}
        </p>
        <p className="mt-1 text-sm leading-relaxed text-zinc-400">{preview}</p>
      </div>

      {item.status === "loading" ? (
        <div className="flex items-center gap-2 px-4 py-10 text-sm text-zinc-500">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin text-emerald-400/90" />
          {L.loadingStatus}
        </div>
      ) : item.status === "error" ? (
        <p className="text-error px-4 py-8 text-sm">{item.error}</p>
      ) : item.data ? (
        <div className="divide-y divide-zinc-800">
          <div className={SECTION_PAD}>
            <SectionTitle>{L.sectionSelection}</SectionTitle>
            <SectionBody>
              <p className="text-[0.9375rem] font-semibold text-zinc-100">
                <span>{item.data.original}</span>
                {item.data.inputType === "word" &&
                item.data.sourcePronunciation.trim().length > 0 ? (
                  <span className="ml-2 inline font-serif text-[0.9em] font-normal tracking-wide text-zinc-400/80">
                    {item.data.sourcePronunciation.trim()}
                  </span>
                ) : null}
              </p>
            </SectionBody>
          </div>
          {item.data.inputType === "word" &&
          item.data.translation.trim().length > 0 ? (
            <div className={SECTION_PAD}>
              <SectionTitle>{L.quickGlossTitle}</SectionTitle>
              <SectionBody>
                <p className="text-sm font-medium leading-relaxed text-zinc-400">
                  {item.data.translation.trim()}
                </p>
              </SectionBody>
            </div>
          ) : null}
          {item.data.inputType === "word"
            ? renderWordAnalysis(item.data, L)
            : item.data.inputType === "sentence"
              ? renderSentence(item.data, L, W)
              : renderMultiple(item.data, L, W)}
        </div>
      ) : (
        <p className="px-4 py-8 text-sm text-zinc-500">{W.noAnalysisData}</p>
      )}
    </article>
  );
}
