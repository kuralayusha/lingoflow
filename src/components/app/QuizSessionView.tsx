"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import {
  getQuizPool,
  postQuizAnswer,
  postQuizComplete,
} from "@/lib/client-api";
import { queryKeys } from "@/lib/query-keys";
import type { QuizSessionSummaryItem } from "@/lib/training-quiz";
import type { PoolSource } from "@/lib/training-flashcard";
import type { QuizQuestion } from "@/lib/training-quiz";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { CheckCircle2, ChevronLeft, Loader2, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";

type Phase = "question" | "result";

export function QuizSessionView() {
  const { t, dictionary } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = searchParams.get("source") as PoolSource | null;
  const cardLang = searchParams.get("cardLang")?.trim() ?? "";

  const isValidSource = source === "library" || source === "global";
  const resolvedSource: PoolSource = source === "global" ? "global" : "library";

  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("question");
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    is_correct: boolean;
    correct_answer: string;
  } | null>(null);
  const [summary, setSummary] = useState<QuizSessionSummaryItem[]>([]);
  const [done, setDone] = useState(false);
  const [showAddToLibrary, setShowAddToLibrary] = useState(false);
  const [wordsToAdd, setWordsToAdd] = useState<Set<string>>(new Set());
  const [completeError, setCompleteError] = useState<string | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const finalSummaryRef = useRef<QuizSessionSummaryItem[]>([]);

  const poolQueryEnabled = isValidSource && cardLang.length > 0;
  const poolQuery = useQuery({
    queryKey: isValidSource
      ? queryKeys.quizPool({ source: resolvedSource, cardLang })
      : ["quiz-pool-invalid"],
    enabled: poolQueryEnabled,
    queryFn: () =>
      getQuizPool({
        poolSource: resolvedSource,
        cardSourceLang: cardLang,
      }),
  });

  const questions: QuizQuestion[] = poolQuery.data?.questions ?? [];
  const warning = poolQuery.data?.warning ?? null;
  const poolMeta = poolQuery.data
    ? {
        poolSource: poolQuery.data.poolSource,
        cardSourceLang: poolQuery.data.cardSourceLang,
        targetLang: poolQuery.data.targetLang,
        sessionId: poolQuery.data.sessionId,
      }
    : null;

  const current = questions[index] ?? null;

  const answerMutation = useMutation({ mutationFn: postQuizAnswer });
  const completeMutation = useMutation({ mutationFn: postQuizComplete });

  const loadError = useMemo(() => {
    if (!isValidSource) return t("training.quiz.errors.invalidSource");
    if (!cardLang) return t("training.quiz.errors.missingCardLang");
    if (poolQuery.isError && poolQuery.error) {
      return poolQuery.error.message || t("training.quiz.errors.poolLoadFailed");
    }
    if (poolQuery.isSuccess && questions.length === 0) {
      return t("training.quiz.errors.noQuestions");
    }
    return null;
  }, [cardLang, isValidSource, poolQuery.error, poolQuery.isError, poolQuery.isSuccess, questions.length, t]);

  const submitAnswer = async (answer: string) => {
    if (!current || !poolMeta || answerMutation.isPending || phase === "result") return;

    const responseTimeMs = Date.now() - questionStartRef.current;
    setSelectedAnswer(answer);

    try {
      const data = await answerMutation.mutateAsync({
        questionId: current.questionId,
        selectedAnswer: answer,
        responseTimeMs,
        sessionId: poolMeta.sessionId,
        poolSource: poolMeta.poolSource,
        cardSourceLang: poolMeta.cardSourceLang,
      });

      const newItem: QuizSessionSummaryItem = {
        word_analysis_id: data.word_analysis_id,
        question_id: data.question_id,
        was_tracked: data.was_tracked,
        is_correct: data.is_correct,
        selected_answer: data.selected_answer,
        correct_answer: data.correct_answer,
        mastery_before: data.mastery_before,
        mastery_after: data.mastery_after,
      };

      const nextSummary = [...summary, newItem];
      setSummary(nextSummary);
      finalSummaryRef.current = nextSummary;
      setLastResult({ is_correct: data.is_correct, correct_answer: data.correct_answer });
      setPhase("result");

      if (!data.is_correct && poolMeta.poolSource === "global") {
        setWordsToAdd((prev) => new Set([...prev, data.word_analysis_id]));
      }
    } catch (err) {
      setCompleteError(
        err instanceof Error && err.message
          ? err.message
          : t("training.quiz.errors.networkError"),
      );
    }
  };

  const finishSession = async (wordsToAddIds: string[]) => {
    if (!poolMeta) return;
    setCompleteError(null);
    try {
      await completeMutation.mutateAsync({
        poolSource: poolMeta.poolSource,
        cardSourceLang: poolMeta.cardSourceLang,
        sessionId: poolMeta.sessionId,
        summary: finalSummaryRef.current,
        wordsToAdd: wordsToAddIds,
      });
    } catch (err) {
      setCompleteError(
        err instanceof Error && err.message
          ? err.message
          : t("training.quiz.errors.networkError"),
      );
    }
    setShowAddToLibrary(false);
    setDone(true);
  };

  const advance = async () => {
    const isLastQuestion = index + 1 >= questions.length;

    if (isLastQuestion) {
      if (resolvedSource === "global" && wordsToAdd.size > 0) {
        setShowAddToLibrary(true);
      } else {
        await finishSession([]);
      }
    } else {
      setPhase("question");
      setSelectedAnswer(null);
      setLastResult(null);
      setIndex((i) => i + 1);
      questionStartRef.current = Date.now();
    }
  };

  if (poolQuery.isPending) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-on-surface-variant">
        <Loader2 className="h-10 w-10 animate-spin text-tertiary" aria-hidden />
        <p>{t("training.quiz.loading.preparing")}</p>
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
          {t("training.quiz.backToTraining")}
        </Link>
      </div>
    );
  }

  if (showAddToLibrary && wordsToAdd.size > 0) {
    const incorrectWords = summary
      .filter((s) => !s.is_correct && wordsToAdd.has(s.word_analysis_id))
      .reduce<{ wordAnalysisId: string; term: string }[]>((acc, s) => {
        if (!acc.find((x) => x.wordAnalysisId === s.word_analysis_id)) {
          acc.push({
            wordAnalysisId: s.word_analysis_id,
            term: questions.find((q) => q.wordAnalysisId === s.word_analysis_id)?.term ?? s.correct_answer,
          });
        }
        return acc;
      }, []);

    return (
      <AddToLibraryDialog
        words={incorrectWords}
        wordsToAdd={wordsToAdd}
        onToggle={(waId) => {
          setWordsToAdd((prev) => {
            const next = new Set(prev);
            if (next.has(waId)) next.delete(waId);
            else next.add(waId);
            return next;
          });
        }}
        onAdd={() => void finishSession([...wordsToAdd])}
        onSkip={() => void finishSession([])}
        isBusy={completeMutation.isPending}
        dictionary={dictionary}
      />
    );
  }

  if (done) {
    const correct = summary.filter((s) => s.is_correct).length;
    return (
      <div className="max-w-lg space-y-6 text-center">
        <h1 className="font-headline text-on-surface text-4xl font-black tracking-tight">
          {dictionary.training.quiz.sessionComplete.title}
        </h1>
        <p className="text-on-surface-variant text-base leading-relaxed">
          {dictionary.training.quiz.sessionComplete.subtitle}
        </p>
        <p className="text-on-surface text-lg font-semibold">
          {correct} / {summary.length}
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
            {dictionary.training.quiz.buttons.trainingHome}
          </button>
          <button
            type="button"
            onClick={() => {
              setDone(false);
              setIndex(0);
              setSummary([]);
              finalSummaryRef.current = [];
              setPhase("question");
              setSelectedAnswer(null);
              setLastResult(null);
              setWordsToAdd(new Set());
              setCompleteError(null);
              questionStartRef.current = Date.now();
              void poolQuery.refetch();
            }}
            className="border-outline-variant text-on-surface font-label rounded-xl border px-6 py-3 font-semibold"
          >
            {dictionary.training.quiz.buttons.newSession}
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const isLastQuestion = index + 1 >= questions.length;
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
          {dictionary.training.quiz.nav.back}
        </Link>
        <p className="text-on-surface-variant font-label min-w-0 text-xs leading-snug sm:text-sm">
          <span className="tabular-nums">
            {index + 1} / {questions.length}
          </span>
          {poolMeta ? (
            <span className="text-on-surface-variant/70 mt-1 block sm:ml-2 sm:mt-0 sm:inline">
              (
              {poolMeta.poolSource === "library"
                ? dictionary.training.quiz.poolSource.library
                : dictionary.training.quiz.poolSource.global}{" "}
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

      <div
        className={cn(
          "border-outline-variant/30 bg-surface-container-high w-full rounded-2xl border p-5 shadow-lg sm:p-8",
          phase === "result" && lastResult?.is_correct && "border-tertiary/40",
          phase === "result" && lastResult && !lastResult.is_correct && "border-error/40",
        )}
      >
        <p className="text-on-surface-variant font-label mb-3 text-xs uppercase tracking-wide">
          {dictionary.training.quiz.card.chooseAnswer}
        </p>
        <p className="text-on-background font-headline mb-6 break-words text-lg font-bold leading-relaxed sm:text-xl">
          {current.questionText}
        </p>

        {current.translation ? (
          <p className="text-on-surface-variant mb-6 text-sm">
            <span className="font-medium">{dictionary.training.quiz.card.hintLabel}:</span>{" "}
            {current.translation}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {current.options.map((option) => {
            const isSelected = selectedAnswer === option;
            const isCorrectOption =
              phase === "result" &&
              option.toLowerCase() === current.correctAnswer.toLowerCase();
            const isWrongSelected =
              phase === "result" && isSelected && !isCorrectOption;

            return (
              <button
                key={option}
                type="button"
                disabled={phase === "result" || answerMutation.isPending}
                onClick={() => void submitAnswer(option)}
                className={cn(
                  "rounded-xl border-2 px-4 py-3 text-left text-sm font-semibold transition-colors",
                  "border-outline-variant/30 text-on-surface bg-surface-container",
                  phase === "question" && "hover:bg-surface-bright",
                  isCorrectOption && "border-tertiary bg-tertiary/10 text-tertiary",
                  isWrongSelected && "border-error bg-error/10 text-error",
                  "disabled:cursor-default",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>

        {phase === "result" && lastResult ? (
          <div className="mt-6 flex items-center gap-2">
            {lastResult.is_correct ? (
              <>
                <CheckCircle2 className="text-tertiary h-5 w-5 shrink-0" aria-hidden />
                <span className="text-tertiary font-semibold">
                  {dictionary.training.quiz.result.correct}
                </span>
              </>
            ) : (
              <>
                <XCircle className="text-error h-5 w-5 shrink-0" aria-hidden />
                <span className="text-error font-semibold">
                  {dictionary.training.quiz.result.incorrect}
                  {" — "}
                  <span className="font-bold">{lastResult.correct_answer}</span>
                </span>
              </>
            )}
          </div>
        ) : null}
      </div>

      {phase === "result" ? (
        <button
          type="button"
          disabled={completeMutation.isPending}
          onClick={() => void advance()}
          className="from-tertiary to-[#2dd462] text-on-tertiary font-headline w-full rounded-xl bg-gradient-to-r py-4 font-bold shadow-lg transition-opacity disabled:opacity-50"
        >
          {completeMutation.isPending ? (
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          ) : isLastQuestion ? (
            dictionary.training.quiz.buttons.finish
          ) : (
            dictionary.training.quiz.buttons.continue
          )}
        </button>
      ) : (
        answerMutation.isPending && (
          <div className="flex justify-center">
            <Loader2 className="text-tertiary h-6 w-6 animate-spin" aria-hidden />
          </div>
        )
      )}

      {completeError ? (
        <p className="text-error text-center text-sm">{completeError}</p>
      ) : null}
    </div>
  );
}

type AddToLibraryWord = { wordAnalysisId: string; term: string };

function AddToLibraryDialog({
  words,
  wordsToAdd,
  onToggle,
  onAdd,
  onSkip,
  isBusy,
  dictionary,
}: {
  words: AddToLibraryWord[];
  wordsToAdd: Set<string>;
  onToggle: (waId: string) => void;
  onAdd: () => void;
  onSkip: () => void;
  isBusy: boolean;
  dictionary: ReturnType<typeof useI18n>["dictionary"];
}) {
  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h2 className="font-headline text-on-surface mb-1 text-2xl font-black">
          {dictionary.training.quiz.addToLibrary.title}
        </h2>
        <p className="text-on-surface-variant text-sm">
          {dictionary.training.quiz.addToLibrary.subtitle}
        </p>
      </div>

      <div className="border-outline-variant/20 bg-surface-container-high divide-outline-variant/10 divide-y rounded-xl border">
        {words.map((w) => (
          <label
            key={w.wordAnalysisId}
            className="flex cursor-pointer items-center gap-3 px-4 py-3"
          >
            <input
              type="checkbox"
              checked={wordsToAdd.has(w.wordAnalysisId)}
              onChange={() => onToggle(w.wordAnalysisId)}
              className="accent-secondary h-4 w-4 rounded"
            />
            <span className="text-on-surface font-medium">{w.term}</span>
          </label>
        ))}
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          disabled={isBusy || wordsToAdd.size === 0}
          onClick={onAdd}
          className="from-tertiary to-[#2dd462] text-on-tertiary font-headline flex-1 rounded-xl bg-gradient-to-r py-3 font-bold shadow-lg transition-opacity disabled:opacity-50"
        >
          {isBusy
            ? dictionary.training.quiz.addToLibrary.addingBusy
            : dictionary.training.quiz.addToLibrary.addButton}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onSkip}
          className="border-outline-variant text-on-surface font-label rounded-xl border px-5 py-3 font-semibold"
        >
          {dictionary.training.quiz.addToLibrary.skipButton}
        </button>
      </div>
    </div>
  );
}
