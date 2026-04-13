"use client";

import { LibraryEntrySheet } from "@/components/library/LibraryEntrySheet";
import { getLibraryEntryDetail } from "@/lib/library-entry-detail";
import {
  BadgeCheck,
  Calendar,
  ChevronDown,
  Folder,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";

const LIBRARY_WORDS = [
  {
    word: "Ephemeral",
    gloss: "Geçici, fani",
    mastery: 65,
    lastLabel: "Last practiced: 2 days ago",
    barVariant: "success" as const,
  },
  {
    word: "Serendipity",
    gloss: "Mutlu tesadüf",
    mastery: 88,
    lastLabel: "Last practiced: Today",
    barVariant: "success" as const,
  },
  {
    word: "Luminous",
    gloss: "Işıltılı, parlak",
    mastery: 20,
    lastLabel: "Last practiced: 1 week ago",
    barVariant: "error" as const,
  },
  {
    word: "Quintessential",
    gloss: "Mükemmel örnek",
    mastery: 42,
    lastLabel: "Last practiced: 3 days ago",
    barVariant: "success" as const,
  },
] as const;

const EMPTY_ILLUSTRATION =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBpUQWpXwzkGdWdSGbZG8R63-f-9L8Vi3loXBDY7JOwsd9ODqWum2y5Ip7J087CKwr1bHArxMPR9YPacsyQA_N6JMxfuvx5Viy7T9nohzmEbPb_HEXoc21vy4231UUzVs7ZOKkZ9Ycbw2sIg-hQgkWSq9vS65SZZGCVkDB33aZ7OtImTYCvqKTU_g6Y8vbF2IV4jS_YekTDq2x1I0XEelJaBsbQKAWQYpro-WUwp5gXTZEaquo489Al8dp-fJFaFTeyP1qZXnEdJDju";

type BarVariant = "success" | "error";

function MasteryTrack({
  mastery,
  variant,
}: {
  mastery: number;
  variant: BarVariant;
}) {
  return (
    <div className="bg-surface-container-highest h-1 w-full overflow-hidden rounded-full">
      <div
        className={`h-full ${variant === "error" ? "bg-error" : "bg-tertiary shadow-[0_0_10px_rgba(74,225,118,0.4)]"}`}
        style={{ width: `${mastery}%` }}
      />
    </div>
  );
}

function MasteryBar({
  mastery,
  variant,
}: {
  mastery: number;
  variant: BarVariant;
}) {
  return (
    <div>
      <div className="text-on-surface-variant mb-1 flex justify-between text-[10px] font-bold tracking-widest uppercase">
        <span>Mastery</span>
        <span>{mastery}%</span>
      </div>
      <MasteryTrack mastery={mastery} variant={variant} />
    </div>
  );
}

/** Liste satırı: tek satırlık ince mastery göstergesi */
function MasteryBarCompact({
  mastery,
  variant,
}: {
  mastery: number;
  variant: BarVariant;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="min-w-0 flex-1">
        <MasteryTrack mastery={mastery} variant={variant} />
      </div>
      <span className="text-on-surface w-10 shrink-0 text-right text-xs font-bold tabular-nums">
        {mastery}%
      </span>
    </div>
  );
}

export default function LibraryPage() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sheetWord, setSheetWord] = useState<string | null>(null);
  const sheetDetail = sheetWord ? getLibraryEntryDetail(sheetWord) : null;

  function openEntrySheet(word: string) {
    if (getLibraryEntryDetail(word)) setSheetWord(word);
  }

  return (
    <div className="relative">
      <div
        className="pointer-events-none fixed -bottom-48 -left-48 z-0 h-[600px] w-[600px] rounded-full bg-primary/5 blur-[150px]"
        aria-hidden
      />

      {/* Header Section */}
      <div className="mb-8 flex items-end justify-between">
        <div>
          <h2 className="font-headline text-on-surface mb-1 text-4xl font-black tracking-tighter uppercase">
            My Library
          </h2>
          <p className="font-label text-on-primary-container text-sm">
            1,248 words synchronized across your digital flow.
          </p>
        </div>
        <div className="flex gap-4">
          <div
            className="bg-surface-container-low flex rounded-lg p-1"
            role="group"
            aria-label="View mode"
          >
            <button
              type="button"
              onClick={() => setView("grid")}
              className={`rounded-md p-2 transition-colors ${
                view === "grid"
                  ? "bg-surface-container-high text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-primary"
              }`}
              aria-pressed={view === "grid"}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-5 w-5" strokeWidth={2} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`rounded-md p-2 transition-colors ${
                view === "list"
                  ? "bg-surface-container-high text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-primary"
              }`}
              aria-pressed={view === "list"}
              aria-label="List view"
            >
              <List className="h-5 w-5" strokeWidth={2} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar / Filters */}
      <div className="glass-panel border-outline-variant/10 mb-8 flex flex-wrap items-center gap-4 rounded-xl border p-4">
        <button
          type="button"
          className="bg-surface-container-highest/30 text-on-surface hover:bg-surface-container-highest/50 font-label flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm transition-all"
        >
          <span className="opacity-60">Language:</span>
          <span className="font-bold">EN-TR</span>
          <ChevronDown className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          className="bg-surface-container-highest/30 text-on-surface hover:bg-surface-container-highest/50 font-label flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm transition-all"
        >
          <span className="opacity-60">Status:</span>
          <span className="font-bold">Learning</span>
          <ChevronDown className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          className="bg-surface-container-highest/30 text-on-surface hover:bg-surface-container-highest/50 font-label flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm transition-all"
        >
          <span className="opacity-60">Sort:</span>
          <span className="font-bold">Recent</span>
          <ChevronDown className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            className="text-on-primary bg-primary hover:brightness-110 flex items-center gap-2 rounded-lg px-6 py-2 font-bold transition-all"
          >
            <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
            New Entry
          </button>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {LIBRARY_WORDS.map((entry) => (
            <div key={entry.word} className="group relative">
              <button
                type="button"
                onClick={() => openEntrySheet(entry.word)}
                className="hover:bg-surface-bright group-hover:-translate-y-1 relative w-full transform overflow-hidden rounded-xl bg-surface-container-low p-6 text-left transition-all duration-300"
                aria-label={`${entry.word} — detayı aç`}
              >
                <div className="mb-4">
                  <h3 className="text-on-surface mb-1 text-2xl font-black tracking-tight">
                    {entry.word}
                  </h3>
                  <p className="text-secondary font-medium italic">{entry.gloss}</p>
                </div>
                <div className="space-y-4">
                  <MasteryBar
                    mastery={entry.mastery}
                    variant={entry.barVariant === "error" ? "error" : "success"}
                  />
                  <div className="text-on-surface-variant flex items-center gap-2 text-xs">
                    <Calendar className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                    <span>{entry.lastLabel}</span>
                  </div>
                </div>
                <div className="shimmer-card pointer-events-none absolute inset-0" />
              </button>
              <button
                type="button"
                className="text-on-surface-variant hover:text-primary absolute top-4 right-4 z-[2] cursor-pointer rounded-md p-1 opacity-0 transition-opacity group-hover:opacity-100"
                aria-label={`More actions for ${entry.word}`}
              >
                <MoreVertical className="h-5 w-5" strokeWidth={2} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {/* Tablo başlığı — sadece md+ */}
          <div
            className="border-outline-variant/15 text-on-surface-variant font-label hidden grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] gap-4 border-b px-4 py-2 pr-14 text-[10px] font-bold tracking-widest uppercase md:grid"
            role="row"
          >
            <span>Word</span>
            <span>Mastery</span>
            <span className="min-w-0">Last practiced</span>
          </div>

          <ul className="flex flex-col gap-2" aria-label="Word list">
            {LIBRARY_WORDS.map((entry) => {
              const bar =
                entry.barVariant === "error" ? ("error" as const) : ("success" as const);
              return (
                <li key={entry.word}>
                  <div className="group relative">
                    <button
                      type="button"
                      onClick={() => openEntrySheet(entry.word)}
                      className="border-outline-variant/10 hover:bg-surface-bright hover:border-outline-variant/25 relative w-full overflow-hidden rounded-xl border bg-surface-container-low px-4 py-3 text-left shadow-sm transition-colors md:py-3.5"
                      aria-label={`${entry.word} — detayı aç`}
                    >
                      <div className="relative z-[1] grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(10rem,14rem)_minmax(8rem,1fr)] md:items-center md:gap-4 md:pr-12">
                        <div className="min-w-0">
                          <h3 className="text-on-surface font-headline text-lg font-black tracking-tight md:text-xl">
                            {entry.word}
                          </h3>
                          <p className="text-secondary mt-0.5 text-sm font-medium italic">
                            {entry.gloss}
                          </p>
                        </div>

                        <div className="md:pt-0">
                          <p className="text-on-surface-variant font-label mb-1 text-[10px] font-bold tracking-widest uppercase md:hidden">
                            Mastery
                          </p>
                          <MasteryBarCompact mastery={entry.mastery} variant={bar} />
                        </div>

                        <div className="text-on-surface-variant flex items-center gap-2 text-xs md:justify-start">
                          <Calendar
                            className="text-on-surface-variant/80 h-4 w-4 shrink-0"
                            strokeWidth={2}
                            aria-hidden
                          />
                          <span className="min-w-0 leading-snug">{entry.lastLabel}</span>
                        </div>
                      </div>
                      <div className="shimmer-card pointer-events-none absolute inset-0 opacity-40" />
                    </button>
                    <div className="absolute top-1/2 right-3 z-[2] -translate-y-1/2 md:right-4">
                      <button
                        type="button"
                        className="text-on-surface-variant hover:text-primary rounded-md p-1.5 transition-colors"
                        aria-label={`More actions for ${entry.word}`}
                      >
                        <MoreVertical className="h-5 w-5" strokeWidth={2} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Empty state */}
      <div className="hidden flex-col items-center justify-center py-24 text-center">
        <div className="relative mb-8 h-64 w-64">
          <div className="bg-secondary/10 absolute inset-0 rounded-full blur-[100px]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Illustration of a clean library"
            className="relative z-10 h-full w-full object-contain opacity-60 mix-blend-screen grayscale transition-all duration-700 hover:grayscale-0"
            src={EMPTY_ILLUSTRATION}
          />
        </div>
        <h3 className="font-headline text-on-surface mb-2 text-2xl font-black">
          Your library is waiting to be filled
        </h3>
        <p className="text-on-surface-variant mb-8 max-w-sm leading-relaxed">
          Start capturing words with the Chrome extension to build your
          personalized cognitive network.
        </p>
        <button
          type="button"
          className="border-primary/20 bg-surface-container-high text-primary hover:bg-surface-bright rounded-lg border px-8 py-3 font-bold transition-all"
        >
          Download Extension
        </button>
      </div>

      {/* Batch actions floating bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-8 z-40 flex justify-center px-4">
        <div
          className="animate-bounce-subtle text-on-primary bg-primary pointer-events-auto flex items-center gap-6 rounded-full px-8 py-4 shadow-2xl shadow-black/50"
          role="toolbar"
          aria-label="Batch actions"
        >
          <div className="border-on-primary/20 flex items-center gap-3 border-r pr-6">
            <span className="text-lg font-black">3</span>
            <span className="font-label text-xs font-bold tracking-widest uppercase">
              Selected
            </span>
          </div>
          <div className="flex gap-4">
            <button
              type="button"
              className="hover:scale-110 flex items-center gap-2 transition-transform"
            >
              <BadgeCheck className="h-5 w-5" strokeWidth={2} aria-hidden />
              <span className="text-xs font-bold">Mark as Mastered</span>
            </button>
            <button
              type="button"
              className="hover:scale-110 flex items-center gap-2 transition-transform"
            >
              <Folder className="h-5 w-5" strokeWidth={2} aria-hidden />
              <span className="text-xs font-bold">Move to Folder</span>
            </button>
            <button
              type="button"
              className="text-on-error-container/80 hover:scale-110 flex items-center gap-2 transition-transform"
            >
              <Trash2 className="h-5 w-5" strokeWidth={2} aria-hidden />
              <span className="text-xs font-bold">Delete</span>
            </button>
          </div>
          <button
            type="button"
            className="hover:bg-on-primary/10 ml-4 rounded-full p-1 transition-colors"
            aria-label="Close batch bar"
          >
            <X className="h-5 w-5" strokeWidth={2} />
          </button>
        </div>
      </div>

      <LibraryEntrySheet
        open={sheetDetail !== null}
        onClose={() => setSheetWord(null)}
        detail={sheetDetail}
      />
    </div>
  );
}
