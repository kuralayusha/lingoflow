"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import { useProfile } from "@/components/providers/ProfileProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettingsQuery } from "@/hooks/use-settings-query";
import { getSettings, patchSettings } from "@/lib/client-api";
import { useExtensionVersionProbe } from "@/hooks/use-extension-version-probe";
import { useSettingsDeviceBucket } from "@/hooks/use-settings-device-bucket";
import { getExtensionInstallUrl } from "@/lib/extension-install-url";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { resolveUiLocale } from "@/lib/i18n/config";
import { EXTENSION_PACKAGE_VERSION } from "@/lib/extension-version";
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

const EXTENSION_INSTALL_URL = getExtensionInstallUrl();

function AppleLogoMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="currentColor"
        d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"
      />
    </svg>
  );
}

function GooglePlayBadgeMark({ className }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#01875f] ${className ?? ""}`}
      aria-hidden="true"
    >
      <svg
        className="h-5 w-5 text-white"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path fill="currentColor" d="M8 5v14l11-7L8 5z" />
      </svg>
    </span>
  );
}

export default function SettingsPage() {
  const { setTargetLanguageLocal } = useProfile();
  const { refreshNonce, triggerPageRefresh } = useProtectedPageRefresh();
  const { dictionary, setLocale, t } = useI18n();
  const extensionVersionProbe = useExtensionVersionProbe();
  const deviceBucket = useSettingsDeviceBucket();
  const isDesktop = deviceBucket === "desktop";
  const isIos = deviceBucket === "ios";
  const isAndroid = deviceBucket === "android";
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
  const [ecosystemResyncing, setEcosystemResyncing] = useState(false);
  const [extensionSyncMessage, setExtensionSyncMessage] = useState<{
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

  async function handleEcosystemResync() {
    if (!isDesktop || ecosystemResyncing) return;
    setEcosystemResyncing(true);
    setExtensionSyncMessage(null);
    try {
      const fresh = await getSettings();
      queryClient.setQueryData(queryKeys.settings, fresh);
      triggerPageRefresh();
      setExtensionSyncMessage({
        type: "ok",
        text: dictionary.settings.extension.resyncWebSuccess,
      });
    } catch {
      setExtensionSyncMessage({
        type: "err",
        text: dictionary.settings.extension.resyncWebError,
      });
    } finally {
      setEcosystemResyncing(false);
    }
  }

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

        {/* Extension Sync — lg:self-start: sol sütun yüksekliğine uzamaz, içeriğe göre boylanır */}
        <section className="border-secondary/10 bg-surface-container-low flex flex-col gap-6 rounded-[2rem] border p-6 sm:p-8 lg:col-span-5 lg:h-fit lg:self-start lg:max-h-none">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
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
            <div className="border-outline-variant/10 space-y-2 rounded-xl border bg-surface-container-lowest/80 p-4">
              <p className="text-on-surface-variant text-[10px] font-bold tracking-widest uppercase">
                {dictionary.settings.extension.packagedVersionLabel}
              </p>
              <p className="text-on-surface font-mono text-sm font-semibold">
                v{EXTENSION_PACKAGE_VERSION}
              </p>
              <p className="text-on-surface-variant mt-2 text-xs">
                {t("settings.extension.latestBuildLine", {
                  version: extensionVersionProbe.latest,
                })}
              </p>
              {extensionVersionProbe.installed ? (
                <p className="text-on-surface-variant text-xs">
                  {t("settings.extension.installedBuildLine", {
                    version: extensionVersionProbe.installed,
                  })}
                </p>
              ) : (
                <p className="text-on-surface-variant text-xs italic">
                  {dictionary.settings.extension.extensionNotDetectedHint}
                </p>
              )}
              {extensionVersionProbe.outdated ? (
                <p className="text-error mt-2 text-sm font-medium">
                  {dictionary.settings.extension.updateAvailableNotice}
                </p>
              ) : null}
            </div>
            {!isDesktop ? (
              <p className="text-on-surface-variant text-xs leading-relaxed">
                {dictionary.settings.extension.mobileExtensionNote}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            disabled={!isDesktop || ecosystemResyncing || loading}
            aria-disabled={!isDesktop || ecosystemResyncing}
            title={
              !isDesktop
                ? dictionary.settings.extension.mobileExtensionNote
                : undefined
            }
            onClick={() => void handleEcosystemResync()}
            className="border-secondary/20 from-secondary/10 to-primary/10 text-secondary flex w-full items-center justify-center gap-2 rounded-xl border bg-gradient-to-r py-4 text-sm font-bold transition-all enabled:hover:brightness-125 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw
              className={`h-5 w-5 ${ecosystemResyncing ? "animate-spin" : ""}`}
              strokeWidth={2}
              aria-hidden
            />
            {ecosystemResyncing
              ? dictionary.settings.extension.resyncWebInProgress
              : dictionary.settings.extension.resyncButton}
          </button>
          {extensionSyncMessage ? (
            <p
              role="status"
              className={
                extensionSyncMessage.type === "ok"
                  ? "text-tertiary text-sm font-medium"
                  : "text-error text-sm font-medium"
              }
            >
              {extensionSyncMessage.text}
            </p>
          ) : null}
          {isDesktop && EXTENSION_INSTALL_URL ? (
            <a
              href={EXTENSION_INSTALL_URL}
              download
              className="bg-secondary text-on-secondary-fixed hover:brightness-110 focus-visible:ring-secondary/50 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all focus-visible:ring-2 focus-visible:outline-none"
            >
              <Download className="h-5 w-5" strokeWidth={2} aria-hidden />
              {dictionary.settings.extension.downloadButton}
            </a>
          ) : null}
          {isIos ? (
            <button
              type="button"
              className="flex w-full cursor-default items-center justify-center gap-3 rounded-xl border border-black/10 bg-white py-4 text-sm font-bold text-black shadow-sm transition-opacity hover:opacity-95 dark:border-white/20 dark:bg-zinc-100 dark:text-black"
              aria-label={dictionary.settings.extension.appStoreButtonAria}
              onClick={() => {
                /* Yerel uygulama bağlantısı yakında */
              }}
            >
              <AppleLogoMark className="h-6 w-6 shrink-0" />
              {dictionary.settings.extension.appStoreCta}
            </button>
          ) : null}
          {isAndroid ? (
            <button
              type="button"
              disabled
              className="border-outline-variant/25 flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl border bg-surface-container-highest py-4 pr-5 pl-4 text-left text-sm font-bold opacity-75"
              aria-label={dictionary.settings.extension.googlePlayButtonAria}
            >
              <GooglePlayBadgeMark />
              <span className="text-on-surface min-w-0 flex-1">
                {dictionary.settings.extension.googlePlayComingSoon}
              </span>
            </button>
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
