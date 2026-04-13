"use client";

import { useState } from "react";

import { cn } from "@/lib/cn";
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  GraduationCap,
  Layers,
  Library,
  ListChecks,
  PenLine,
  Timer,
} from "lucide-react";

const LIBRARY_STACK_IMG_1 =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBbLpgrMPbtz0Dlv974xRvIs5KBJfzZ4xMo0aWjxezPzjD3h8mdcBukuCc2nhSm61YX1B7lmnxdox6Oo9yj-vWdsIfZrhfIFb6HnjSgpdCswH_YRuwFsg92e5gGzXqj_I_N8DnCLQcXMd_MdI8LFt2WdcGRfmVb4eMvEnPsD8vJn07-iXMwVCMtBQph3XI0vN78htgtlvKI_I_2NtyQgRmCbRtVkHPdz7_kHzJALRLl7IX3ufpx7iGJEGx9e2XVGnTUVNYwB7Qc3HxU";

const LIBRARY_STACK_IMG_2 =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBrFlWNV3vePmvXhIygVgPzTad1ARCjoXpi7sNlnaeDrPJVgXlB8606FbUDWjkE5_YOEGGsSlU0VU0C9KXFd6e2A_IhAw_lryLnq9CLG76t5qH5nNI4qAA6UwVK7fN6VRr493FGlZ1TCkjVb7SQ1vAXi790QGg68CjZP3uftEOZOeWdfX73lLg4espkmYHKXwBFD51K9TKx9AmVelIW8006Bm9tiKCiXTDeI4Rd-COl2KIGoyVfZWmKII1h_bMgu57T24nIKcyQc93L";

type Source = "library" | "packs";
type Mode = "flashcards" | "quiz" | "writing";

export function TrainingPageContent() {
  const [source, setSource] = useState<Source>("library");
  const [mode, setMode] = useState<Mode>("flashcards");

  return (
    <>
      <header className="mb-12">
        <h1 className="font-headline text-on-background mb-3 text-4xl font-black tracking-tighter md:text-5xl">
          Start Your Flow Session
        </h1>
        <p className="text-on-surface-variant text-lg">
          Choose your source and training mode.
        </p>
      </header>

      {/* Select Source */}
      <section className="mb-16">
        <div className="mb-6 flex items-center gap-2">
          <Layers className="text-tertiary h-6 w-6" aria-hidden />
          <h2 className="font-headline text-primary text-xl font-bold tracking-tight">
            Select Source
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
          <button
            type="button"
            onClick={() => setSource("library")}
            className={cn(
              "group relative text-left outline-none md:col-span-3",
              "focus-visible:ring-secondary/40 rounded-xl focus-visible:ring-2",
            )}
          >
            <div
              className={cn(
                "border-outline-variant/20 h-full rounded-xl border bg-surface-container-high p-8 transition-all duration-300",
                "group-hover:bg-surface-bright group-hover:scale-[1.02] active:scale-[0.98]",
                source === "library" && "border-secondary/40 ring-secondary/20 shadow-[0_0_32px_rgba(210,187,255,0.08)] ring-2",
              )}
            >
              <div className="flex h-full flex-col">
                <div className="bg-secondary/10 group-hover:bg-secondary/20 mb-6 flex h-14 w-14 items-center justify-center rounded-2xl transition-colors">
                  <Library className="text-secondary h-8 w-8" strokeWidth={2} />
                </div>
                <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold">
                  My Library
                </h3>
                <p className="text-on-surface-variant">
                  Practice words you&apos;ve personally saved.
                </p>
                <div className="mt-auto flex items-center gap-4 pt-8">
                  <div className="flex -space-x-2">
                    <div className="border-surface-container-high bg-primary/20 h-8 w-8 overflow-hidden rounded-full border-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt=""
                        className="h-full w-full object-cover"
                        src={LIBRARY_STACK_IMG_1}
                      />
                    </div>
                    <div className="border-surface-container-high bg-secondary/20 h-8 w-8 overflow-hidden rounded-full border-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt=""
                        className="h-full w-full object-cover"
                        src={LIBRARY_STACK_IMG_2}
                      />
                    </div>
                  </div>
                  <span className="text-on-surface-variant font-label text-xs">
                    1,240 terms ready
                  </span>
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSource("packs")}
            className={cn(
              "group relative text-left outline-none md:col-span-2",
              "focus-visible:ring-secondary/40 rounded-xl focus-visible:ring-2",
            )}
          >
            <div
              className={cn(
                "border-outline-variant/20 h-full rounded-xl border bg-surface-container-high p-8 transition-all duration-300",
                "group-hover:bg-surface-bright group-hover:scale-[1.02] active:scale-[0.98]",
                source === "packs" &&
                  "border-secondary/40 ring-secondary/20 shadow-[0_0_32px_rgba(210,187,255,0.08)] ring-2",
              )}
            >
              <div className="flex h-full flex-col">
                <div className="bg-primary/10 group-hover:bg-primary/20 mb-6 flex h-14 w-14 items-center justify-center rounded-2xl transition-colors">
                  <Globe className="text-primary h-8 w-8" strokeWidth={2} />
                </div>
                <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold">
                  Global Packs
                </h3>
                <p className="text-on-surface-variant">
                  Explore curated collections from the community.
                </p>
                <div className="mt-auto pt-8">
                  <div className="border-tertiary/10 bg-tertiary-container/30 inline-flex items-center gap-2 rounded-full border px-3 py-1">
                    <span className="bg-tertiary h-2 w-2 rounded-full" />
                    <span className="text-on-tertiary-container font-label text-xs">
                      Trending Now
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Training Mode */}
      <section className="mb-20">
        <div className="mb-6 flex items-center gap-2">
          <GraduationCap className="text-secondary h-6 w-6" aria-hidden />
          <h2 className="font-headline text-primary text-xl font-bold tracking-tight">
            Training Mode
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setMode("flashcards")}
            className="group cursor-pointer text-left outline-none"
          >
            <div
              className={cn(
                "rounded-xl p-6 transition-all duration-300",
                mode === "flashcards"
                  ? "border-tertiary bg-surface-container-high shadow-[0_0_32px_rgba(74,225,118,0.15)] border-2"
                  : "border-transparent hover:border-outline-variant/30 border bg-surface-container-low hover:bg-surface-container-high",
              )}
            >
              <div className="mb-4 flex items-start justify-between">
                <Layers
                  className={cn(
                    "h-8 w-8",
                    mode === "flashcards"
                      ? "text-tertiary"
                      : "text-on-surface-variant",
                  )}
                  strokeWidth={2}
                />
                {mode === "flashcards" ? (
                  <CheckCircle2 className="text-tertiary h-5 w-5" strokeWidth={2} />
                ) : null}
              </div>
              <h4 className="font-headline text-on-surface mb-1 font-bold">
                Flashcards
              </h4>
              <p className="text-on-surface-variant text-sm leading-relaxed">
                Standard spaced repetition.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode("quiz")}
            className="group cursor-pointer text-left outline-none"
          >
            <div
              className={cn(
                "rounded-xl p-6 transition-all duration-300",
                mode === "quiz"
                  ? "border-tertiary bg-surface-container-high shadow-[0_0_32px_rgba(74,225,118,0.15)] border-2"
                  : "border-transparent hover:border-outline-variant/30 border bg-surface-container-low hover:bg-surface-container-high",
              )}
            >
              <div className="mb-4 flex items-start justify-between">
                <ListChecks
                  className={cn(
                    "h-8 w-8",
                    mode === "quiz"
                      ? "text-tertiary"
                      : "text-on-surface-variant",
                  )}
                  strokeWidth={2}
                />
                {mode === "quiz" ? (
                  <CheckCircle2 className="text-tertiary h-5 w-5" strokeWidth={2} />
                ) : null}
              </div>
              <h4 className="font-headline text-on-surface mb-1 font-bold">Quiz</h4>
              <p className="text-on-surface-variant text-sm leading-relaxed">
                Test your knowledge with multiple choice.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode("writing")}
            className="group cursor-pointer text-left outline-none"
          >
            <div
              className={cn(
                "rounded-xl p-6 transition-all duration-300",
                mode === "writing"
                  ? "border-tertiary bg-surface-container-high shadow-[0_0_32px_rgba(74,225,118,0.15)] border-2"
                  : "border-transparent hover:border-outline-variant/30 border bg-surface-container-low hover:bg-surface-container-high",
              )}
            >
              <div className="mb-4 flex items-start justify-between">
                <PenLine
                  className={cn(
                    "h-8 w-8",
                    mode === "writing"
                      ? "text-tertiary"
                      : "text-on-surface-variant",
                  )}
                  strokeWidth={2}
                />
                {mode === "writing" ? (
                  <CheckCircle2 className="text-tertiary h-5 w-5" strokeWidth={2} />
                ) : null}
              </div>
              <h4 className="font-headline text-on-surface mb-1 font-bold">
                Writing
              </h4>
              <p className="text-on-surface-variant text-sm leading-relaxed">
                Practice spelling and sentence structure.
              </p>
            </div>
          </button>
        </div>
      </section>

      <footer className="flex flex-col items-center gap-6">
        <button
          type="button"
          className="from-tertiary to-[#2dd462] text-on-tertiary font-headline group relative w-full rounded-xl bg-gradient-to-r px-12 py-5 text-lg font-black shadow-[0_0_40px_rgba(74,225,118,0.2)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_0_60px_rgba(74,225,118,0.4)] active:scale-[0.97] md:w-auto"
        >
          <span className="flex items-center justify-center gap-3">
            Start Training Session
            <ChevronRight
              className="h-5 w-5 transition-transform group-hover:translate-x-1"
              aria-hidden
              strokeWidth={2.5}
            />
          </span>
        </button>
        <p className="text-on-surface-variant/60 font-label flex items-center gap-2 text-sm">
          <Timer className="h-4 w-4" aria-hidden />
          Estimated session time: 12 minutes
        </p>
      </footer>
    </>
  );
}
