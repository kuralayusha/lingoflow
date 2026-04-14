"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import type {
  FlashcardCardPayload,
  PoolSource,
  TrainingSessionSummaryItem,
} from "@/lib/training-flashcard";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { ChevronLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type PoolResponse = {
  ok: boolean;
  data?: {
    poolSource: PoolSource;
    cardSourceLang: string;
    targetLang: string;
    cards: FlashcardCardPayload[];
    warning?: string;
  };
  error?: string;
};

export function FlashcardSessionView() {
  const { t, dictionary } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = searchParams.get("source") as PoolSource | null;
  const cardLang = searchParams.get("cardLang")?.trim() ?? "";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cards, setCards] = useState<FlashcardCardPayload[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [poolMeta, setPoolMeta] = useState<{
    poolSource: PoolSource;
    cardSourceLang: string;
    targetLang: string;
  } | null>(null);

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<TrainingSessionSummaryItem[]>([]);
  const [done, setDone] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const loadPool = useCallback(async () => {
    if (source !== "library" && source !== "global") {
      setLoadError(t("training.flashcard.errors.invalidSource"));
      setLoading(false);
      return;
    }
    if (!cardLang) {
      setLoadError(t("training.flashcard.errors.missingCardLang"));
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const r = await fetch("/api/training/flashcard/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          poolSource: source,
          cardSourceLang: cardLang,
        }),
      });
      const j = (await r.json()) as PoolResponse;
      if (!r.ok || !j.ok || !j.data) {
        setLoadError(j.error ?? t("training.flashcard.errors.poolLoadFailed"));
        setLoading(false);
        return;
      }
      setCards(j.data.cards);
      setWarning(j.data.warning ?? null);
      setPoolMeta({
        poolSource: j.data.poolSource,
        cardSourceLang: j.data.cardSourceLang,
        targetLang: j.data.targetLang,
      });
      if (j.data.cards.length === 0) {
        setLoadError(t("training.flashcard.errors.noCards"));
      }
    } catch {
      setLoadError(t("training.flashcard.errors.networkError"));
    } finally {
      setLoading(false);
    }
  }, [source, cardLang, t]);

  useEffect(() => {
    void loadPool();
  }, [loadPool]);

  const current = cards[index] ?? null;

  const submitAnswer = async (answer: "known" | "unknown") => {
    if (!current || !poolMeta || submitting) return;
    setSubmitting(true);
    setCompleteError(null);
    try {
      const r = await fetch("/api/training/flashcard/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          wordAnalysisId: current.wordAnalysisId,
          answer,
          poolSource: poolMeta.poolSource,
          cardSourceLang: poolMeta.cardSourceLang,
        }),
      });
      const j = (await r.json()) as {
        ok?: boolean;
        data?: {
          word_analysis_id: string;
          was_tracked: boolean;
          answer: "known" | "unknown";
          mastery_before: number | null;
          mastery_after: number;
        };
        error?: string;
      };
      if (!r.ok || !j.ok || !j.data) {
        setCompleteError(j.error ?? t("training.flashcard.errors.answerSaveFailed"));
        setSubmitting(false);
        return;
      }

      const newItem: TrainingSessionSummaryItem = {
        word_analysis_id: j.data.word_analysis_id,
        was_tracked: j.data.was_tracked,
        answer: j.data.answer,
        mastery_before: j.data.mastery_before,
        mastery_after: j.data.mastery_after,
      };
      const finalSummary = [...summary, newItem];
      setSummary(finalSummary);

      setFlipped(false);
      if (index + 1 >= cards.length) {
        const cr = await fetch("/api/training/flashcard/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            poolSource: poolMeta.poolSource,
            cardSourceLang: poolMeta.cardSourceLang,
            summary: finalSummary,
          }),
        });
        const cj = (await cr.json()) as { ok?: boolean; error?: string };
        if (!cr.ok || !cj.ok) {
          setCompleteError(cj.error ?? t("training.flashcard.errors.sessionCompleteFailed"));
          setSubmitting(false);
          return;
        }
        setDone(true);
      } else {
        setIndex((i) => i + 1);
      }
    } catch {
      setCompleteError(t("training.flashcard.errors.networkError"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-on-surface-variant">
        <Loader2 className="h-10 w-10 animate-spin text-tertiary" aria-hidden />
        <p>{t("training.flashcard.loading.preparing")}</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-lg space-y-4">
        <p className="text-error">{loadError}</p>
        <Link
          href="/training"
          className="text-secondary inline-flex items-center gap-2 font-medium hover:underline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t("training.flashcard.backToTraining")}
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="max-w-lg space-y-6 text-center">
        <h1 className="font-headline text-on-surface text-4xl font-black tracking-tight">
          {dictionary.training.flashcard.sessionComplete.title}
        </h1>
        <p className="text-on-surface-variant text-base leading-relaxed">
          {dictionary.training.flashcard.sessionComplete.subtitle}
        </p>
        {completeError ? (
          <p className="text-error text-sm">{completeError}</p>
        ) : null}
        <div className="flex flex-wrap justify-center gap-4">
          <button
            type="button"
            onClick={() => router.push("/training")}
            className="bg-secondary text-on-secondary font-label rounded-xl px-6 py-3 font-semibold"
          >
            {dictionary.training.flashcard.buttons.trainingHome}
          </button>
          <button
            type="button"
            onClick={() => {
              setDone(false);
              setIndex(0);
              setSummary([]);
              setFlipped(false);
              void loadPool();
            }}
            className="border-outline-variant text-on-surface font-label rounded-xl border px-6 py-3 font-semibold"
          >
            {dictionary.training.flashcard.buttons.newPool}
          </button>
        </div>
      </div>
    );
  }

  if (!current) {
    return null;
  }

  const langLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === poolMeta?.cardSourceLang)?.label ??
    poolMeta?.cardSourceLang;

  return (
    <div className="mx-auto min-w-0 max-w-xl space-y-6 px-0 sm:space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <Link
          href="/training"
          className="text-on-surface-variant hover:text-on-surface inline-flex w-fit items-center gap-1 text-sm"
        >
          <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
          {dictionary.training.flashcard.nav.back}
        </Link>
        <p className="text-on-surface-variant font-label min-w-0 text-xs leading-snug sm:text-sm">
          <span className="tabular-nums">
            {index + 1} / {cards.length}
          </span>
          {poolMeta ? (
            <span className="text-on-surface-variant/70 mt-1 block sm:ml-2 sm:mt-0 sm:inline">
              (
              {poolMeta.poolSource === "library"
                ? dictionary.training.flashcard.poolSource.library
                : dictionary.training.flashcard.poolSource.global}{" "}
              · {langLabel})
            </span>
          ) : null}
        </p>
      </div>

      {warning ? (
        <p className="text-on-surface-variant bg-surface-container-high rounded-lg px-4 py-2 text-sm">
          {warning}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className={cn(
          "border-outline-variant/30 bg-surface-container-high w-full rounded-2xl border p-5 text-left shadow-lg transition-all sm:p-8 md:p-10",
          "hover:border-secondary/30 min-h-[180px] focus-visible:ring-secondary/40 focus:outline-none focus-visible:ring-2 sm:min-h-[220px]",
        )}
      >
        {!flipped ? (
          <div className="space-y-3">
            <p className="text-on-surface-variant font-label text-xs uppercase tracking-wide">
              {dictionary.training.flashcard.card.frontLabel}
            </p>
            <p className="text-on-background font-headline text-xl font-bold leading-snug break-words sm:text-2xl">
              {current.frontText}
            </p>
            <p className="text-on-surface-variant text-sm">
              {dictionary.training.flashcard.card.tapToFlip}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-on-surface-variant font-label text-xs uppercase tracking-wide">
              {dictionary.training.flashcard.card.backLabel}
            </p>
            {current.back.translation ? (
              <p className="text-secondary font-headline text-xl font-semibold">
                {current.back.translation}
              </p>
            ) : null}
            {current.back.meaning ? (
              <p className="text-on-surface text-base leading-relaxed">
                {current.back.meaning}
              </p>
            ) : null}
            {current.back.grammar ? (
              <p className="text-on-surface-variant text-sm">{current.back.grammar}</p>
            ) : null}
            {current.back.sourcePronunciation ? (
              <p className="text-on-surface-variant font-mono text-sm">
                {current.back.sourcePronunciation}
              </p>
            ) : null}
            <p className="text-on-surface-variant text-sm">
              {dictionary.training.flashcard.card.tapToFlipFront}
            </p>
          </div>
        )}
      </button>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submitAnswer("unknown")}
          className="border-error/40 text-error font-headline min-h-[48px] rounded-xl border-2 py-3 text-sm font-bold transition-opacity disabled:opacity-50 sm:min-h-0 sm:py-4 sm:text-base"
        >
          {submitting ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          ) : (
            dictionary.training.flashcard.answers.unknown
          )}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submitAnswer("known")}
          className="from-tertiary to-[#2dd462] text-on-tertiary font-headline min-h-[48px] rounded-xl bg-gradient-to-r py-3 text-sm font-bold shadow-lg transition-opacity disabled:opacity-50 sm:min-h-0 sm:py-4 sm:text-base"
        >
          {submitting ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          ) : (
            dictionary.training.flashcard.answers.known
          )}
        </button>
      </div>

      {completeError ? (
        <p className="text-error text-center text-sm">{completeError}</p>
      ) : null}
    </div>
  );
}
