"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettingsQuery } from "@/hooks/use-settings-query";
import { patchSettings } from "@/lib/client-api";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { resolveUiLocale } from "@/lib/i18n/config";
import { queryKeys } from "@/lib/query-keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronDown,
  Download,
  Pencil,
  Puzzle,
  RefreshCw,
  Trash2,
  User,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

const EXTENSION_ID = "lingoflow-ext-v1";

const BILLING_ROWS = [
  { date: "Nov 24, 2024", amount: "$29.00" },
  { date: "Oct 24, 2024", amount: "$29.00" },
  { date: "Sep 24, 2024", amount: "$29.00" },
] as const;

const EXTENSION_INSTALL_URL = (() => {
  const raw = process.env.NEXT_PUBLIC_EXTENSION_INSTALL_URL?.trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.replace(/^\/?public\//, "/");
})();

export default function SettingsPage() {
  const { setTargetLanguageLocal } = useProfile();
  const { refreshNonce } = useProtectedPageRefresh();
  const { dictionary, setLocale, t } = useI18n();
  const queryClient = useQueryClient();
  const settingsQuery = useSettingsQuery();
  const prevRefreshNonceRef = useRef(refreshNonce);
  const langId = useId();
  const sourceLangId = useId();
  const nameId = useId();
  const autoAddId = useId();
  /** null = henüz yerel düzenleme yok; sunucudaki targetLanguage kullanılır */
  const [preferredLanguage, setPreferredLanguage] = useState<string | null>(null);
  /** null = henüz yerel düzenleme yok; sunucu değeri kullanılır */
  const [sourceLanguage, setSourceLanguage] = useState<string | null>(null);
  /** null = sunucudaki autoAddToLibrary */
  const [autoAddToLibrary, setAutoAddToLibrary] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const loading = settingsQuery.isPending;
  const email =
    typeof settingsQuery.data?.email === "string" ? settingsQuery.data.email : "";

  const saveMutation = useMutation({
    mutationFn: patchSettings,
    onSuccess: async (_data, variables) => {
      const tl =
        typeof variables.preferred_language === "string" &&
        variables.preferred_language.trim()
          ? variables.preferred_language.trim()
          : "en";
      setLocale(resolveUiLocale(tl));
      setTargetLanguageLocal(tl);
      setPreferredLanguage(null);
      setSourceLanguage(null);
      setAutoAddToLibrary(null);
      setName("");
      setMessage({
        type: "ok",
        text: dictionary.settings.account.saveSuccess,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
    onError: (error) => {
      setMessage({
        type: "err",
        text:
          error instanceof Error
            ? error.message
            : dictionary.settings.account.networkError,
      });
    },
  });
  const saving = saveMutation.isPending;

  const initialPreferredLanguage =
    settingsQuery.data?.targetLanguage && settingsQuery.data.targetLanguage.trim()
      ? settingsQuery.data.targetLanguage
      : "en";
  const initialName =
    typeof settingsQuery.data?.name === "string" ? settingsQuery.data.name : "";

  const initialSourceLanguage =
    typeof settingsQuery.data?.sourceLanguage === "string" &&
    settingsQuery.data.sourceLanguage.trim()
      ? settingsQuery.data.sourceLanguage.trim()
      : "";

  const initialAutoAddToLibrary =
    settingsQuery.data?.autoAddToLibrary !== false;

  const resolvedAutoAddToLibrary = useMemo(
    () =>
      autoAddToLibrary !== null ? autoAddToLibrary : initialAutoAddToLibrary,
    [autoAddToLibrary, initialAutoAddToLibrary],
  );

  const resolvedSourceLanguage = useMemo(
    () =>
      sourceLanguage !== null ? sourceLanguage : initialSourceLanguage,
    [sourceLanguage, initialSourceLanguage],
  );

  const resolvedPreferredLanguage = useMemo(
    () =>
      preferredLanguage !== null ? preferredLanguage : initialPreferredLanguage,
    [preferredLanguage, initialPreferredLanguage],
  );
  const resolvedName = useMemo(
    () => (name.trim() ? name : initialName),
    [name, initialName],
  );

  useEffect(() => {
    if (prevRefreshNonceRef.current === refreshNonce) return;
    prevRefreshNonceRef.current = refreshNonce;
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings });
  }, [refreshNonce, queryClient]);

  async function onSubmitSettings(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    await saveMutation.mutateAsync({
      preferred_language: resolvedPreferredLanguage,
      name: resolvedName.trim(),
      sourceLanguage:
        resolvedSourceLanguage.trim() === ""
          ? null
          : resolvedSourceLanguage.trim(),
      autoAddToLibrary: resolvedAutoAddToLibrary,
    });
  }

  return (
    <div className="relative overflow-hidden">
      <ProtectedPageHeader
        marginBottomClass="mb-10 lg:mb-12"
        title={dictionary.settings.title}
        description={dictionary.settings.subtitle}
      />

      <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Account */}
        <section className="bg-surface-container-low flex flex-col gap-8 rounded-[2rem] p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-center gap-4">
            <div className="bg-surface-container-highest flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
              <User
                className="text-primary h-6 w-6"
                strokeWidth={2}
                aria-hidden
              />
            </div>
            <div>
              <h2 className="font-headline text-on-surface text-xl font-bold">
                {dictionary.settings.account.title}
              </h2>
              <p className="text-on-surface-variant text-sm">
                {dictionary.settings.account.subtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="border-outline-variant/5 bg-surface-container-lowest rounded-2xl border p-5 sm:p-6">
              <p className="text-on-surface-variant mb-2 text-xs font-bold tracking-widest uppercase">
                {dictionary.settings.account.email}
              </p>
              {loading ? (
                <Skeleton className="h-5 w-full max-w-xs" aria-hidden />
              ) : (
                <p className="text-on-surface font-medium break-all">
                  {email || dictionary.common.dash}
                </p>
              )}
            </div>
            <div className="border-outline-variant/5 bg-surface-container-lowest flex items-center justify-between gap-3 rounded-2xl border p-5 sm:p-6">
              <div className="min-w-0">
                <p className="text-on-surface-variant mb-2 text-xs font-bold tracking-widest uppercase">
                  {dictionary.settings.account.security}
                </p>
                <p className="text-on-surface text-sm font-medium sm:text-base">
                  {dictionary.settings.account.securityDescription}
                </p>
              </div>
              <Link
                href="/forgot-password"
                className="text-primary hover:bg-on-surface/5 shrink-0 rounded-lg p-2 transition-colors"
                aria-label={dictionary.settings.account.resetPasswordAriaLabel}
              >
                <Pencil className="h-5 w-5" strokeWidth={2} />
              </Link>
            </div>
          </div>

          <form
            onSubmit={onSubmitSettings}
            className="border-outline-variant/10 space-y-6 border-t pt-6"
          >
            <div className="space-y-2">
              <label
                htmlFor={nameId}
                className="text-on-surface-variant ml-1 block text-[11px] font-bold tracking-widest uppercase"
              >
                {dictionary.settings.account.displayNameLabel}
              </label>
              {loading ? (
                <Skeleton className="h-14 w-full rounded-xl" aria-hidden />
              ) : (
                <input
                  id={nameId}
                  value={resolvedName}
                  onChange={(e) => setName(e.target.value.trimStart())}
                  disabled={saving}
                  autoComplete="nickname"
                  className="text-on-surface placeholder:text-on-surface-variant/30 bg-surface-container-highest/50 focus:ring-tertiary/40 w-full rounded-xl border-none py-4 px-5 outline-none transition-all focus:ring-2"
                  placeholder={
                    dictionary.settings.account.displayNamePlaceholder
                  }
                />
              )}
              <p className="text-on-surface-variant text-xs">
                {dictionary.settings.account.displayNameHelp}
              </p>
            </div>

            <div className="space-y-3">
              <label
                htmlFor={langId}
                className="text-on-surface-variant block text-xs font-bold tracking-widest uppercase"
              >
                {dictionary.settings.account.targetLanguageLabel}
              </label>
              {loading ? (
                <Skeleton className="h-14 w-full rounded-xl" aria-hidden />
              ) : (
                <div className="relative">
                  <select
                    id={langId}
                    value={resolvedPreferredLanguage}
                    disabled={saving}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="border-outline-variant/30 bg-surface-container-highest text-on-surface focus:border-tertiary focus:ring-tertiary/35 h-14 w-full cursor-pointer appearance-none rounded-xl border px-4 pr-12 text-base font-medium shadow-sm transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label} ({opt.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="text-on-surface-variant pointer-events-none absolute top-1/2 right-4 h-5 w-5 -translate-y-1/2"
                    strokeWidth={2}
                    aria-hidden
                  />
                </div>
              )}
              <p className="text-on-surface-variant text-xs leading-relaxed">
                {dictionary.settings.account.targetLanguageHelp}
              </p>
            </div>

            <div className="space-y-3">
              <label
                htmlFor={sourceLangId}
                className="text-on-surface-variant block text-xs font-bold tracking-widest uppercase"
              >
                {dictionary.settings.account.sourceLanguageLabel}
              </label>
              {loading ? (
                <Skeleton className="h-14 w-full rounded-xl" aria-hidden />
              ) : (
                <div className="relative">
                  <select
                    id={sourceLangId}
                    value={resolvedSourceLanguage}
                    disabled={saving}
                    onChange={(e) => setSourceLanguage(e.target.value)}
                    className="border-outline-variant/30 bg-surface-container-highest text-on-surface focus:border-tertiary focus:ring-tertiary/35 h-14 w-full cursor-pointer appearance-none rounded-xl border px-4 pr-12 text-base font-medium shadow-sm transition outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {dictionary.settings.account.sourceLanguageAuto}
                    </option>
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label} ({opt.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="text-on-surface-variant pointer-events-none absolute top-1/2 right-4 h-5 w-5 -translate-y-1/2"
                    strokeWidth={2}
                    aria-hidden
                  />
                </div>
              )}
              <p className="text-on-surface-variant text-xs leading-relaxed">
                {dictionary.settings.account.sourceLanguageHelp}
              </p>
            </div>

            <div className="border-outline-variant/20 flex flex-col gap-3 rounded-xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <label
                  htmlFor={autoAddId}
                  className="text-on-surface-variant block text-xs font-bold tracking-widest uppercase"
                >
                  {dictionary.settings.account.autoAddToLibraryLabel}
                </label>
                <p className="text-on-surface-variant text-xs leading-relaxed">
                  {dictionary.settings.account.autoAddToLibraryHelp}
                </p>
              </div>
              {loading ? (
                <Skeleton className="h-8 w-14 shrink-0 rounded-full" aria-hidden />
              ) : (
                <input
                  id={autoAddId}
                  type="checkbox"
                  role="switch"
                  className="border-outline-variant bg-surface-container-highest accent-tertiary h-8 w-14 shrink-0 cursor-pointer rounded-full"
                  checked={resolvedAutoAddToLibrary}
                  disabled={saving}
                  onChange={(e) => setAutoAddToLibrary(e.target.checked)}
                  aria-checked={resolvedAutoAddToLibrary}
                />
              )}
            </div>

            <button
              type="submit"
              disabled={loading || saving}
              className="bg-secondary text-on-secondary-fixed hover:brightness-110 focus-visible:ring-secondary/50 h-12 w-full rounded-xl text-sm font-bold shadow-[0_4px_24px_rgba(210,187,255,0.2)] transition-all focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 md:w-auto md:px-10"
            >
              {saving
                ? dictionary.settings.account.savingButton
                : dictionary.settings.account.saveButton}
            </button>

            {message ? (
              <p
                role="status"
                className={
                  message.type === "ok"
                    ? "text-tertiary text-sm font-medium"
                    : "text-error text-sm font-medium"
                }
              >
                {message.text}
              </p>
            ) : null}
          </form>

          <div className="border-outline-variant/10 flex flex-wrap gap-3 border-t pt-4 sm:gap-4">
            <Link
              href="/forgot-password"
              className="bg-surface-container-high text-primary hover:bg-surface-bright inline-flex items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition-all active:scale-[0.98] sm:px-6"
            >
              {dictionary.settings.account.resetPasswordButton}
            </Link>
            <button
              type="button"
              className="text-error hover:bg-error/10 flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-all active:scale-[0.98] sm:px-6"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden />
              {dictionary.settings.account.deleteAccountButton}
            </button>
          </div>
        </section>

        {/* Extension Sync */}
        <section className="border-secondary/10 bg-surface-container-low flex flex-col justify-between rounded-[2rem] border p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="mb-8 flex items-center justify-between gap-3">
              <h2 className="font-headline text-on-surface text-xl font-bold">
                {dictionary.settings.extension.title}
              </h2>
              <div className="bg-tertiary-container/30 flex items-center gap-2 rounded-full px-3 py-1">
                <span className="bg-tertiary shadow-[0_0_8px_#4ae176] h-2 w-2 animate-pulse rounded-full" />
                <span className="text-on-tertiary-container text-[10px] font-black tracking-tighter uppercase">
                  {dictionary.settings.extension.active}
                </span>
              </div>
            </div>
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="bg-surface-container-highest flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                  <Puzzle className="text-secondary h-5 w-5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <p className="text-on-surface-variant text-xs font-bold tracking-widest uppercase">
                    {dictionary.settings.extension.extensionId}
                  </p>
                  <code className="text-secondary font-mono text-sm">
                    {EXTENSION_ID}
                  </code>
                </div>
              </div>
              <p className="text-on-surface-variant text-sm leading-relaxed">
                {dictionary.settings.extension.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="border-secondary/20 from-secondary/10 to-primary/10 text-secondary hover:brightness-125 mt-8 flex w-full items-center justify-center gap-2 rounded-xl border bg-gradient-to-r py-4 text-sm font-bold transition-all"
          >
            <RefreshCw className="h-5 w-5" strokeWidth={2} aria-hidden />
            {dictionary.settings.extension.resyncButton}
          </button>
          {EXTENSION_INSTALL_URL ? (
            <a
              href={EXTENSION_INSTALL_URL}
              download
              className="bg-secondary text-on-secondary-fixed hover:brightness-110 focus-visible:ring-secondary/50 mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all focus-visible:ring-2 focus-visible:outline-none"
            >
              <Download className="h-5 w-5" strokeWidth={2} aria-hidden />
              {dictionary.settings.extension.downloadButton}
            </a>
          ) : null}
        </section>

        {/* Billing */}
        <section className="bg-surface-container-low flex flex-col gap-6 rounded-[2rem] p-6 sm:p-8 lg:col-span-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-headline text-on-surface text-xl font-bold">
                {dictionary.settings.billing.title}
              </h2>
              <p className="text-on-surface-variant mt-1 text-sm">
                {dictionary.settings.billing.subtitle}
              </p>
            </div>
            <div className="from-secondary to-on-secondary-fixed-variant w-fit rounded-full bg-gradient-to-r px-5 py-2 text-xs font-black tracking-tighter text-white uppercase shadow-lg shadow-secondary/20">
              {dictionary.settings.billing.plan}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="bg-surface-container-lowest flex min-h-[160px] flex-col justify-between rounded-2xl p-6">
              <div>
                <p className="text-on-surface-variant mb-1 text-[10px] font-bold tracking-widest uppercase">
                  {dictionary.settings.billing.nextBillingDateLabel}
                </p>
                <p className="font-headline text-primary text-2xl font-bold">
                  Dec 24, 2024
                </p>
              </div>
              <button
                type="button"
                className="text-secondary mt-4 flex w-fit items-center gap-2 text-sm font-bold hover:underline"
              >
                {dictionary.settings.billing.updatePaymentMethod}
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
              </button>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl p-6">
              <p className="text-on-surface-variant mb-4 text-[10px] font-bold tracking-widest uppercase">
                {dictionary.settings.billing.billingHistoryLabel}
              </p>
              <div className="space-y-4">
                {BILLING_ROWS.map((row) => (
                  <div
                    key={row.date}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="text-on-surface-variant shrink-0">
                      {row.date}
                    </span>
                    <span className="font-bold">{row.amount}</span>
                    <button
                      type="button"
                      className="text-on-surface-variant hover:text-primary shrink-0 rounded p-1 transition-colors"
                      aria-label={t(
                        "settings.billing.downloadInvoiceAriaLabel",
                        {
                          date: row.date,
                        },
                      )}
                    >
                      <Download className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Neural Tokens Usage — geçici olarak gizli
          <div className="border-outline-variant/10 from-primary-container to-surface-container-high relative mt-2 flex flex-col gap-6 overflow-hidden rounded-2xl border bg-gradient-to-r p-6 sm:flex-row sm:items-center">
            <div className="from-secondary/5 absolute top-0 right-0 bottom-0 w-32 bg-gradient-to-l to-transparent" />
            <div className="bg-tertiary/10 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl">
              <Zap className="text-tertiary h-6 w-6" strokeWidth={2} />
            </div>
            <div className="relative z-[1] min-w-0 flex-1">
              <p className="mb-1 text-sm font-bold">Neural Tokens Usage</p>
              <p className="text-on-surface-variant text-xs leading-relaxed">
                You&apos;ve used 84% of your monthly priority processing capacity.
                Tokens reset in 12 days.
              </p>
            </div>
            <div className="relative z-[1] ml-auto flex shrink-0 items-center justify-center">
              <div className="border-surface-container-highest relative flex h-16 w-16 items-center justify-center rounded-full border-4">
                <svg
                  className="absolute inset-0 h-full w-full -rotate-90"
                  viewBox="0 0 64 64"
                  aria-hidden
                >
                  <circle
                    className="text-surface-container-highest"
                    cx="32"
                    cy="32"
                    r="28"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <circle
                    className="text-tertiary"
                    cx="32"
                    cy="32"
                    r="28"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="175"
                    strokeDashoffset="28"
                    strokeWidth="4"
                  />
                </svg>
                <span className="text-[10px] font-black">84%</span>
              </div>
            </div>
          </div>
          */}
        </section>
      </div>

      <footer className="mt-16 flex flex-col items-start justify-between gap-4 opacity-40 sm:mt-20 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <div className="bg-secondary h-2 w-2 rounded-full" />
          <span className="text-[10px] font-bold tracking-widest uppercase">
            {dictionary.settings.footer.systemOperational}
          </span>
        </div>
        <p className="text-[10px] font-bold tracking-widest uppercase">
          {dictionary.settings.footer.copyright}
        </p>
      </footer>
    </div>
  );
}
