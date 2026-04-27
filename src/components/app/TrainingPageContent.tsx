"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import {
  CheckCircle2,
  ChevronRight,
  Globe,
  GraduationCap,
  Layers,
  Library,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const LIBRARY_STACK_IMG_1 =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBbLpgrMPbtz0Dlv974xRvIs5KBJfzZ4xMo0aWjxezPzjD3h8mdcBukuCc2nhSm61YX1B7lmnxdox6Oo9yj-vWdsIfZrhfIFb6HnjSgpdCswH_YRuwFsg92e5gGzXqj_I_N8DnCLQcXMd_MdI8LFt2WdcGRfmVb4eMvEnPsD8vJn07-iXMwVCMtBQph3XI0vN78htgtlvKI_I_2NtyQgRmCbRtVkHPdz7_kHzJALRLl7IX3ufpx7iGJEGx9e2XVGnTUVNYwB7Qc3HxU";
const LIBRARY_STACK_IMG_2 =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBrFlWNV3vePmvXhIygVgPzTad1ARCjoXpi7sNlnaeDrPJVgXlB8606FbUDWjk5_Y0EGGsSlU0VU0C9KXFd6e2A_IhAw_lryLnq9CLG76t5qH5nNI4qAA6UwVK7fN6VRr493FGlZ1TCkjVb7SQ1vAXi790QGg68CjZP3uftEOZOeWdfX73lLg4espkmYHKXwBFD51K9TKx9AmVelIW8006Bm9tiKCiXTDeI4Rd-COl2KIGoyVfZWmKII1h_bMgu57T24nIKcyQc93L";

type PoolSource = "library" | "global";
type TrainingMode = "flashcard" | "quiz";

export function TrainingPageContent() {
  const { t, dictionary } = useI18n();
  const router = useRouter();
  const [source, setSource] = useState<PoolSource>("library");
  const [mode, setMode] = useState<TrainingMode>("flashcard");
  const [modalOpen, setModalOpen] = useState(false);
  const [cardLang, setCardLang] = useState<string>("en");

  const startSession = () => {
    const q = new URLSearchParams({
      source,
      cardLang,
    });
    const basePath =
      mode === "quiz" ? "/training/quiz/session" : "/training/flashcard/session";
    router.push(`${basePath}?${q.toString()}`);
    setModalOpen(false);
  };

  return (
    <>
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="training-lang-title"
        >
          <div className="border-outline-variant/30 bg-surface-container-high relative w-full max-w-md rounded-2xl border p-6 shadow-xl">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="text-on-surface-variant hover:text-on-background absolute right-4 top-4 rounded-lg p-1"
              aria-label={dictionary.trainingPage.modal.closeAria}
            >
              <X className="h-5 w-5" />
            </button>
            <h2
              id="training-lang-title"
              className="font-headline text-on-background mb-2 pr-10 text-xl font-bold"
            >
              {dictionary.trainingPage.modal.title}
            </h2>
            <p className="text-on-surface-variant mb-4 text-sm">
              {dictionary.trainingPage.modal.subtitle}
            </p>
            <label htmlFor="card-lang" className="sr-only">
              {dictionary.trainingPage.modal.sourceLangLabel}
            </label>
            <select
              id="card-lang"
              value={cardLang}
              onChange={(e) => setCardLang(e.target.value)}
              className="border-outline-variant bg-surface text-on-background font-label mb-6 w-full rounded-xl border px-4 py-3"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.code})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={startSession}
              className="from-tertiary to-[#2dd462] text-on-tertiary font-headline w-full rounded-xl bg-gradient-to-r py-4 font-bold shadow-lg"
            >
              {dictionary.trainingPage.modal.startButton}
            </button>
          </div>
        </div>
      ) : null}

      <ProtectedPageHeader
        marginBottomClass="mb-12"
        title={t("trainingPage.title")}
        description={t("trainingPage.subtitle")}
      />

      <section className="mb-16">
        <div className="mb-6 flex items-center gap-2">
          <Layers className="text-tertiary h-6 w-6" aria-hidden />
          <h2 className="font-headline text-on-surface text-xl font-bold tracking-tight">
            {dictionary.trainingPage.sections.source}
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
                "border-outline-variant/20 h-full rounded-xl border bg-surface-container-high p-5 transition-all duration-300 sm:p-8",
                "group-hover:bg-surface-bright group-hover:scale-[1.02] active:scale-[0.98]",
                source === "library" &&
                  "border-secondary/40 ring-secondary/20 shadow-[0_0_32px_rgba(210,187,255,0.08)] ring-2",
              )}
            >
              <div className="flex h-full flex-col">
                <div className="bg-secondary/10 group-hover:bg-secondary/20 mb-4 flex h-12 w-12 items-center justify-center rounded-2xl transition-colors sm:mb-6 sm:h-14 sm:w-14">
                  <Library className="text-secondary h-8 w-8" strokeWidth={2} />
                </div>
                <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold">
                  {dictionary.trainingPage.sourceLibrary.title}
                </h3>
                <p className="text-on-surface-variant">
                  {dictionary.trainingPage.sourceLibrary.description}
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
                </div>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSource("global")}
            className={cn(
              "group relative text-left outline-none md:col-span-2",
              "focus-visible:ring-secondary/40 rounded-xl focus-visible:ring-2",
            )}
          >
            <div
              className={cn(
                "border-outline-variant/20 h-full rounded-xl border bg-surface-container-high p-5 transition-all duration-300 sm:p-8",
                "group-hover:bg-surface-bright group-hover:scale-[1.02] active:scale-[0.98]",
                source === "global" &&
                  "border-secondary/40 ring-secondary/20 shadow-[0_0_32px_rgba(210,187,255,0.08)] ring-2",
              )}
            >
              <div className="flex h-full flex-col">
                <div className="bg-primary/10 group-hover:bg-primary/20 mb-4 flex h-12 w-12 items-center justify-center rounded-2xl transition-colors sm:mb-6 sm:h-14 sm:w-14">
                  <Globe className="text-primary h-8 w-8" strokeWidth={2} />
                </div>
                <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold">
                  {dictionary.trainingPage.sourceGlobal.title}
                </h3>
                <p className="text-on-surface-variant">
                  {dictionary.trainingPage.sourceGlobal.description}
                </p>
                <div className="mt-auto pt-8">
                  <div className="border-tertiary/10 bg-tertiary-container/30 inline-flex items-center gap-2 rounded-full border px-3 py-1">
                    <span className="bg-tertiary h-2 w-2 rounded-full" />
                    <span className="text-on-tertiary-container font-label text-xs">
                      {dictionary.trainingPage.sourceGlobal.badgeRandom}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </button>
        </div>
      </section>

      <section className="mb-20">
        <div className="mb-6 flex items-center gap-2">
          <GraduationCap className="text-secondary h-6 w-6" aria-hidden />
          <h2 className="font-headline text-on-surface text-xl font-bold tracking-tight">
            {dictionary.trainingPage.sections.mode}
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setMode("flashcard")}
            className={cn(
              "rounded-xl border-2 p-6 text-left outline-none transition-all duration-300",
              "focus-visible:ring-tertiary/40 focus-visible:ring-2",
              mode === "flashcard"
                ? "border-tertiary bg-surface-container-high shadow-[0_0_32px_rgba(74,225,118,0.15)]"
                : "border-outline-variant/20 bg-surface-container-high hover:bg-surface-bright",
            )}
          >
            <div className="mb-4 flex items-start justify-between">
              <Layers className="text-tertiary h-8 w-8" strokeWidth={2} />
              {mode === "flashcard" && (
                <CheckCircle2 className="text-tertiary h-5 w-5" strokeWidth={2} />
              )}
            </div>
            <h4 className="font-headline text-on-surface mb-1 font-bold">
              {dictionary.trainingPage.modes.flashcard.title}
            </h4>
            <p className="text-on-surface-variant text-sm leading-relaxed">
              {dictionary.trainingPage.modes.flashcard.description}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setMode("quiz")}
            className={cn(
              "rounded-xl border-2 p-6 text-left outline-none transition-all duration-300",
              "focus-visible:ring-tertiary/40 focus-visible:ring-2",
              mode === "quiz"
                ? "border-tertiary bg-surface-container-high shadow-[0_0_32px_rgba(74,225,118,0.15)]"
                : "border-outline-variant/20 bg-surface-container-high hover:bg-surface-bright",
            )}
          >
            <div className="mb-4 flex items-start justify-between">
              <GraduationCap className="text-secondary h-8 w-8" strokeWidth={2} />
              {mode === "quiz" && (
                <CheckCircle2 className="text-tertiary h-5 w-5" strokeWidth={2} />
              )}
            </div>
            <h4 className="font-headline text-on-surface mb-1 font-bold">
              {dictionary.trainingPage.modes.quiz.title}
            </h4>
            <p className="text-on-surface-variant text-sm leading-relaxed">
              {dictionary.trainingPage.modes.quiz.description}
            </p>
          </button>
          <div className="border-outline-variant/20 text-on-surface-variant/50 rounded-xl border bg-surface-container-low p-6 opacity-60">
            <h4 className="font-headline mb-1 text-base font-bold">
              {dictionary.trainingPage.modes.writing.title}
            </h4>
            <p className="text-sm">{dictionary.trainingPage.modes.writing.soon}</p>
          </div>
        </div>
      </section>

      <footer className="flex flex-col items-center gap-6">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="from-tertiary to-[#2dd462] text-on-tertiary font-headline group relative w-full rounded-xl bg-gradient-to-r px-6 py-4 text-base font-black shadow-[0_0_40px_rgba(74,225,118,0.2)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_0_60px_rgba(74,225,118,0.4)] active:scale-[0.97] sm:px-12 sm:py-5 sm:text-lg md:w-auto"
        >
          <span className="flex items-center justify-center gap-3">
            {dictionary.trainingPage.startSession}
            <ChevronRight
              className="h-5 w-5 transition-transform group-hover:translate-x-1"
              aria-hidden
              strokeWidth={2.5}
            />
          </span>
        </button>
      </footer>
    </>
  );
}
