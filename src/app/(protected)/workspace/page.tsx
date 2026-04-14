"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import {
  WorkspaceResultCard,
  type WorkspaceResultItem,
} from "@/components/workspace/WorkspaceResultCard";
import { useI18n } from "@/components/providers/I18nProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import type { LearnerAnalysisJson } from "@/lib/learner-analysis";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { useCallback, useEffect, useId, useRef, useState } from "react";

const MAX_TEXT_LEN = 2000;

export default function WorkspacePage() {
  const { t, dictionary } = useI18n();
  const W = dictionary.workspacePage;
  const { profile } = useProfile();
  const textareaId = useId();
  const langId = useId();
  const userPickedLang = useRef(false);

  const [text, setText] = useState("");
  const [selectedLang, setSelectedLang] = useState("en");
  const [results, setResults] = useState<WorkspaceResultItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!profile.loading && !userPickedLang.current) {
      setSelectedLang(profile.targetLanguage);
    }
  }, [profile.loading, profile.targetLanguage]);

  const trimmed = text.trim();
  const canSubmit =
    trimmed.length > 0 && trimmed.length <= MAX_TEXT_LEN && !submitting;

  const applyTranslateResponse = useCallback(
    (id: string, res: Response, json: unknown) => {
      const payload = json as {
        ok?: boolean;
        data?: LearnerAnalysisJson;
        fromCache?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.data) {
        setResults((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: "error",
                  error:
                    typeof payload.error === "string"
                      ? payload.error
                      : W.errors.generic,
                }
              : r,
          ),
        );
        return;
      }
      setResults((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                status: "done",
                data: payload.data,
                fromCache: payload.fromCache === true,
              }
            : r,
        ),
      );
    },
    [W.errors.generic],
  );

  const runTranslate = useCallback(
    async (
      id: string,
      sourceText: string,
      targetLanguage: string,
      refresh: boolean,
    ) => {
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: sourceText,
            targetLanguage,
            refresh,
          }),
        });
        const json = (await res.json()) as unknown;
        applyTranslateResponse(id, res, json);
      } catch {
        setResults((prev) =>
          prev.map((r) =>
            r.id === id
              ? { ...r, status: "error", error: W.errors.generic }
              : r,
          ),
        );
      }
    },
    [W.errors.generic, applyTranslateResponse],
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    if (trimmed.length > MAX_TEXT_LEN) return;

    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const item: WorkspaceResultItem = {
      id,
      sourceText: trimmed,
      targetLangCode: selectedLang,
      status: "loading",
    };
    setResults([item]);
    setSubmitting(true);

    void (async () => {
      try {
        await runTranslate(id, trimmed, selectedLang, false);
      } finally {
        setSubmitting(false);
      }
    })();
  }

  const handleRefresh = useCallback(
    (item: WorkspaceResultItem) => {
      setResults((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, status: "loading", error: undefined, fromCache: undefined }
            : r,
        ),
      );
      void runTranslate(item.id, item.sourceText, item.targetLangCode, true);
    },
    [runTranslate],
  );

  const charLabel = t("workspacePage.charCount", {
    current: text.length,
    max: MAX_TEXT_LEN,
  });

  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute bottom-[-10%] left-[5%] z-0 h-[320px] w-[320px] rounded-full bg-tertiary/5 blur-[90px]"
        aria-hidden
      />

      <ProtectedPageHeader
        marginBottomClass="mb-8"
        title={W.title}
        description={W.subtitle}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 mb-10 rounded-2xl border border-zinc-800/70 bg-zinc-950/40 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)] backdrop-blur-sm"
      >
        <label htmlFor={textareaId} className="sr-only">
          {W.textareaLabel}
        </label>
        <textarea
          id={textareaId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={W.textareaPlaceholder}
          rows={8}
          maxLength={MAX_TEXT_LEN}
          className="font-body border-border bg-background/80 text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary/50 focus:ring-primary/20 min-h-[180px] w-full resize-y rounded-xl border px-4 py-3 text-[0.9375rem] leading-relaxed shadow-inner outline-none focus:ring-2"
        />

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <label
              htmlFor={langId}
              className="font-label text-on-surface-variant mb-1.5 block text-xs font-semibold uppercase tracking-wider"
            >
              {W.targetLanguageLabel}
            </label>
            <select
              id={langId}
              value={selectedLang}
              onChange={(e) => {
                userPickedLang.current = true;
                setSelectedLang(e.target.value);
              }}
              className="border-border bg-background/90 text-on-surface focus:border-primary/50 focus:ring-primary/20 h-11 w-full max-w-md rounded-xl border px-3 text-sm outline-none focus:ring-2 sm:w-auto"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="from-primary to-primary-fixed-dim text-on-primary hover:scale-[1.01] inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-r px-6 py-3 text-sm font-bold shadow-md transition-transform disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? W.submitting : W.submit}
          </button>
        </div>

        <p className="font-label text-on-surface-variant mt-3 text-xs">{charLabel}</p>
        {trimmed.length > MAX_TEXT_LEN ? (
          <p className="text-error mt-2 text-sm">
            {t("workspacePage.errors.tooLong", { max: MAX_TEXT_LEN })}
          </p>
        ) : null}
      </form>

      {results.length > 0 ? (
        <section className="relative z-10 space-y-6" aria-label={W.resultsRegionLabel}>
          {results.map((item) => (
            <WorkspaceResultCard
              key={item.id}
              item={item}
              onRefresh={handleRefresh}
            />
          ))}
        </section>
      ) : (
        <p className="text-on-surface-variant font-body relative z-10 text-sm">
          {W.emptyHint}
        </p>
      )}
    </div>
  );
}
