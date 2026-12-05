import { CloudUpload, Zap } from "lucide-react";
import Link from "next/link";

const chromeHref =
  process.env.NEXT_PUBLIC_EXTENSION_INSTALL_URL?.trim() || "#";

export function HeroSection() {
  return (
    <div className="hero-gradient relative px-4 pb-16 pt-32 sm:px-6 sm:pb-24 sm:pt-36 md:px-8 md:pt-40">
      <div className="mx-auto max-w-7xl text-center">
        <div className="border-outline-variant/10 bg-surface-container-low mb-6 inline-flex max-w-[95%] items-center gap-2 rounded-full border px-3 py-1.5 sm:mb-8 sm:px-4">
          <span className="bg-tertiary h-2 w-2 rounded-full" />
          <span className="font-label text-primary text-xs uppercase tracking-widest">
            Understand What You See, Remember What You Understand.
          </span>
        </div>
        <h1 className="font-headline text-on-surface mb-5 text-3xl leading-[1.12] font-bold tracking-tighter sm:mb-6 sm:text-5xl md:text-6xl lg:text-7xl">
          Let Language Learning{" "}
          <span className="text-secondary italic">Flow</span>
        </h1>
        <p className="font-body text-on-surface-variant mx-auto mb-10 max-w-2xl text-base leading-relaxed sm:mb-12 sm:text-lg md:text-xl">
          Bring every word you select in the browser to life with AI.
          An assistant that understands context and supports memory.
        </p>
        <div className="flex w-full max-w-md flex-col items-stretch justify-center gap-3 sm:max-w-none sm:flex-row sm:items-center sm:gap-4">
          <a
            href={chromeHref}
            className="font-headline text-on-secondary-fixed shadow-[0_0_30px_rgba(210,187,255,0.2)] hover:scale-105 animate-pulse-slow rounded-xl bg-gradient-to-r from-secondary to-secondary-gradient-end px-6 py-3.5 text-center text-sm font-bold transition-transform sm:px-8 sm:py-4 sm:text-base"
          >
            Add to Chrome for Free
          </a>
          <Link
            href="/settings"
            className="font-headline text-primary border-outline-variant/20 bg-surface-container-high hover:bg-surface-bright rounded-xl border px-6 py-3.5 text-center text-sm font-bold transition-all sm:px-8 sm:py-4 sm:text-base"
          >
            Open Settings
          </Link>
        </div>

        <div className="relative mx-auto mt-12 max-w-5xl sm:mt-20">
          <div className="border-outline-variant/20 bg-surface-container-lowest overflow-hidden rounded-2xl border shadow-2xl">
            <div className="border-outline-variant/10 bg-surface-container flex h-8 items-center gap-2 border-b px-4">
              <div className="bg-error/40 h-2.5 w-2.5 rounded-full" />
              <div className="bg-secondary/40 h-2.5 w-2.5 rounded-full" />
              <div className="bg-tertiary/40 h-2.5 w-2.5 rounded-full" />
            </div>
            <div className="bg-surface/50 relative p-4 text-left sm:p-8 md:p-12">
              <div className="max-w-2xl space-y-4">
                <h2 className="font-headline text-on-surface text-lg font-bold sm:text-2xl">
                  The philosophy of language learning...
                </h2>
                <p className="font-body text-on-surface-variant text-sm sm:text-base">
                  Language acquisition is not just about memorization. It is
                  about immersion and the{" "}
                  <span className="border-secondary bg-secondary/30 text-secondary border-b-2 px-1">
                    cognitive flow
                  </span>{" "}
                  that happens when you interact with content you actually care
                  about.
                </p>
              </div>
              <div className="glass-panel border-secondary/20 animate-pulse-subtle relative mt-8 w-full max-w-sm rounded-2xl border p-4 shadow-2xl sm:p-6 md:absolute md:top-20 md:right-12 md:mt-0 md:max-w-none md:w-72 lg:right-32">
                <div className="mb-4 flex items-start justify-between">
                  <span className="font-label text-secondary text-xs font-bold tracking-widest uppercase">
                    LingoFlow AI
                  </span>
                  <Zap
                    className="text-secondary h-4 w-4 shrink-0"
                    aria-hidden
                    strokeWidth={2}
                  />
                </div>
                <h3 className="font-headline text-primary mb-1 text-xl font-bold">
                  Cognitive Flow
                </h3>
                <p className="text-on-surface-variant mb-4 text-xs italic">
                  Cognitive Flow
                </p>
                <div className="space-y-3">
                  <div className="border-outline-variant/5 bg-surface-container-highest/40 rounded-lg border p-2.5">
                    <p className="font-body text-on-surface text-xs leading-tight">
                      The state in which the mind is fully focused on an activity
                      and enjoys the process.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bg-tertiary text-on-tertiary-fixed flex w-full items-center justify-center gap-2 rounded-md py-2 text-xs font-bold"
                  >
                    <CloudUpload
                      className="text-on-tertiary-fixed h-4 w-4 shrink-0"
                      aria-hidden
                      strokeWidth={2}
                    />
                    Save to Memory
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-secondary/10 absolute top-1/2 left-1/2 -z-10 h-full w-full -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]" />
        </div>
      </div>
    </div>
  );
}
