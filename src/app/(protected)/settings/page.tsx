"use client";

import { LANGUAGE_OPTIONS } from "@/lib/languages";
import {
  ArrowRight,
  ChevronDown,
  Download,
  Pencil,
  Puzzle,
  RefreshCw,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import { useEffect, useId, useState } from "react";

const EXTENSION_ID = "lingoflow-ext-v1";

const BILLING_ROWS = [
  { date: "Nov 24, 2024", amount: "$29.00" },
  { date: "Oct 24, 2024", amount: "$29.00" },
  { date: "Sep 24, 2024", amount: "$29.00" },
] as const;

export default function SettingsPage() {
  const langId = useId();
  const [value, setValue] = useState("en");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d: { ok?: boolean; targetLanguage?: string }) => {
        if (cancelled || !d.ok || !d.targetLanguage) return;
        setValue(d.targetLanguage);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmitLanguage(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const r = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetLanguage: value }),
      });
      const d = (await r.json()) as { ok?: boolean; error?: string };
      if (d.ok) setMessage({ type: "ok", text: "Kaydedildi." });
      else setMessage({ type: "err", text: d.error ?? "Kaydedilemedi." });
    } catch {
      setMessage({ type: "err", text: "Ağ hatası." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute top-[-10%] right-[-5%] z-0 h-[500px] w-[500px] rounded-full bg-secondary/10 blur-[120px]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute bottom-[-10%] left-[5%] z-0 h-[400px] w-[400px] rounded-full bg-tertiary/5 blur-[100px]"
        aria-hidden
      />

      <header className="relative z-10 mb-10 lg:mb-12">
        <h1 className="font-headline text-primary mb-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Settings &amp; Integrations
        </h1>
        <p className="text-on-surface-variant max-w-2xl text-sm leading-relaxed sm:text-base">
          Configure your neural pathway preferences, manage billing
          subscriptions, and synchronize your browser ecosystem.
        </p>
      </header>

      <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Account */}
        <section className="bg-surface-container-low flex flex-col gap-8 rounded-[2rem] p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-center gap-4">
            <div className="bg-surface-container-highest flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
              <User className="text-primary h-6 w-6" strokeWidth={2} aria-hidden />
            </div>
            <div>
              <h2 className="font-headline text-on-surface text-xl font-bold">
                Account Information
              </h2>
              <p className="text-on-surface-variant text-sm">
                Manage your credentials and security
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="border-outline-variant/5 bg-surface-container-lowest rounded-2xl border p-5 sm:p-6">
              <p className="text-on-surface-variant mb-2 text-xs font-bold tracking-widest uppercase">
                Email Address
              </p>
              <p className="text-on-surface font-medium break-all">
                alex.vanguard@lingoflow.app
              </p>
            </div>
            <div className="border-outline-variant/5 bg-surface-container-lowest flex items-center justify-between gap-3 rounded-2xl border p-5 sm:p-6">
              <div className="min-w-0">
                <p className="text-on-surface-variant mb-2 text-xs font-bold tracking-widest uppercase">
                  Security
                </p>
                <p className="text-on-surface text-sm font-medium sm:text-base">
                  Password last changed 3mo ago
                </p>
              </div>
              <button
                type="button"
                className="text-primary hover:bg-on-surface/5 shrink-0 rounded-lg p-2 transition-colors"
                aria-label="Edit security"
              >
                <Pencil className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
          </div>

          <div className="border-outline-variant/10 flex flex-wrap gap-3 border-t pt-4 sm:gap-4">
            <button
              type="button"
              className="bg-surface-container-high text-primary hover:bg-surface-bright rounded-xl px-5 py-3 text-sm font-bold transition-all active:scale-[0.98] sm:px-6"
            >
              Change Password
            </button>
            <button
              type="button"
              className="text-error hover:bg-error/10 flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-all active:scale-[0.98] sm:px-6"
            >
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden />
              Delete Account
            </button>
          </div>
        </section>

        {/* Extension Sync */}
        <section className="border-secondary/10 bg-surface-container-low flex flex-col justify-between rounded-[2rem] border p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="mb-8 flex items-center justify-between gap-3">
              <h2 className="font-headline text-on-surface text-xl font-bold">
                Extension Sync
              </h2>
              <div className="bg-tertiary-container/30 flex items-center gap-2 rounded-full px-3 py-1">
                <span className="bg-tertiary shadow-[0_0_8px_#4ae176] h-2 w-2 animate-pulse rounded-full" />
                <span className="text-on-tertiary-container text-[10px] font-black tracking-tighter uppercase">
                  Active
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
                    Extension ID
                  </p>
                  <code className="text-secondary font-mono text-sm">{EXTENSION_ID}</code>
                </div>
              </div>
              <p className="text-on-surface-variant text-sm leading-relaxed">
                Your browser extension is currently synchronizing neural context
                and vocabulary maps in real-time across all devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="border-secondary/20 from-secondary/10 to-primary/10 text-secondary hover:brightness-125 mt-8 flex w-full items-center justify-center gap-2 rounded-xl border bg-gradient-to-r py-4 text-sm font-bold transition-all"
          >
            <RefreshCw className="h-5 w-5" strokeWidth={2} aria-hidden />
            Re-sync Ecosystem
          </button>
        </section>

        {/* Preferences — only target language (no theme) */}
        <section className="bg-surface-container-low flex flex-col gap-8 rounded-[2rem] p-6 sm:p-8 lg:col-span-5">
          <div>
            <h2 className="font-headline text-on-surface mb-1 text-xl font-bold">
              Preferences
            </h2>
            <p className="text-on-surface-variant text-sm">
              Personalize your learning environment
            </p>
          </div>

          <form onSubmit={onSubmitLanguage} className="space-y-6">
            <div className="space-y-3">
              <label
                htmlFor={langId}
                className="text-on-surface-variant block text-xs font-bold tracking-widest uppercase"
              >
                Default Target Language
              </label>
              <div className="relative">
                <select
                  id={langId}
                  value={value}
                  disabled={loading}
                  onChange={(e) => setValue(e.target.value)}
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
              <p className="text-on-surface-variant text-xs leading-relaxed">
                Selected text in the extension is analyzed toward this language.
                Larger tap area and clear focus for fewer mistakes.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || saving}
              className="bg-secondary text-on-secondary-fixed hover:brightness-110 focus-visible:ring-secondary/50 h-12 w-full rounded-xl text-sm font-bold shadow-[0_4px_24px_rgba(210,187,255,0.2)] transition-all focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save language preference"}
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
        </section>

        {/* Billing */}
        <section className="bg-surface-container-low flex flex-col gap-6 rounded-[2rem] p-6 sm:p-8 lg:col-span-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-headline text-on-surface text-xl font-bold">
                Billing &amp; Premium
              </h2>
              <p className="text-on-surface-variant mt-1 text-sm">
                Manage your subscription and invoices
              </p>
            </div>
            <div className="from-secondary to-on-secondary-fixed-variant w-fit rounded-full bg-gradient-to-r px-5 py-2 text-xs font-black tracking-tighter text-white uppercase shadow-lg shadow-secondary/20">
              Pro Plan
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="bg-surface-container-lowest flex min-h-[160px] flex-col justify-between rounded-2xl p-6">
              <div>
                <p className="text-on-surface-variant mb-1 text-[10px] font-bold tracking-widest uppercase">
                  Next Billing Date
                </p>
                <p className="font-headline text-primary text-2xl font-bold">
                  Dec 24, 2024
                </p>
              </div>
              <button
                type="button"
                className="text-secondary mt-4 flex w-fit items-center gap-2 text-sm font-bold hover:underline"
              >
                Update Payment Method
                <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
              </button>
            </div>

            <div className="bg-surface-container-lowest rounded-2xl p-6">
              <p className="text-on-surface-variant mb-4 text-[10px] font-bold tracking-widest uppercase">
                Billing History
              </p>
              <div className="space-y-4">
                {BILLING_ROWS.map((row) => (
                  <div
                    key={row.date}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span className="text-on-surface-variant shrink-0">{row.date}</span>
                    <span className="font-bold">{row.amount}</span>
                    <button
                      type="button"
                      className="text-on-surface-variant hover:text-primary shrink-0 rounded p-1 transition-colors"
                      aria-label={`Download invoice ${row.date}`}
                    >
                      <Download className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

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
        </section>
      </div>

      <footer className="mt-16 flex flex-col items-start justify-between gap-4 opacity-40 sm:mt-20 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <div className="bg-secondary h-2 w-2 rounded-full" />
          <span className="text-[10px] font-bold tracking-widest uppercase">
            System Operational v.2.4.0
          </span>
        </div>
        <p className="text-[10px] font-bold tracking-widest uppercase">
          LingoFlow AI © 2026
        </p>
      </footer>
    </div>
  );
}
