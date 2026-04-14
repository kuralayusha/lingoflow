"use client";

import { cn } from "@/lib/cn";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <nav
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-500",
        scrolled
          ? "nav-scrolled"
          : "border-b border-transparent bg-transparent backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8 md:py-4">
        <Link
          href="/"
          className="font-headline min-w-0 shrink text-lg font-bold tracking-tighter text-primary sm:text-xl"
          onClick={() => setMobileOpen(false)}
        >
          LingoFlow AI
        </Link>
        <div className="font-headline hidden items-center gap-8 font-medium tracking-tight md:flex">
          <a
            className="hover:text-secondary border-b-2 border-secondary pb-1 text-primary transition-colors duration-300"
            href="#features"
          >
            Özellikler
          </a>
          <a
            className="text-primary/60 hover:text-secondary transition-colors duration-300"
            href="#pricing"
          >
            Fiyatlandırma
          </a>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/settings"
            className="font-headline bg-primary text-on-primary-fixed hover:bg-primary/90 hidden scale-95 rounded-lg px-4 py-2 text-sm font-semibold transition-transform active:scale-90 md:inline-flex md:px-6"
          >
            Ayarlar
          </Link>
          <button
            type="button"
            className="text-primary hover:bg-primary/10 rounded-lg p-2 md:hidden"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Menüyü kapat" : "Menüyü aç"}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? (
              <X className="h-6 w-6" aria-hidden strokeWidth={2} />
            ) : (
              <Menu className="h-6 w-6" aria-hidden strokeWidth={2} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <>
          <div
            role="presentation"
            className="fixed inset-0 top-16 z-40 bg-black/50 backdrop-blur-sm md:hidden"
            onClick={() => setMobileOpen(false)}
          />
          <div className="border-outline-variant/15 fixed inset-x-0 top-16 z-40 flex max-h-[min(70vh,calc(100dvh-4rem))] flex-col overflow-y-auto border-b bg-[#0b1326]/98 px-4 py-4 shadow-xl backdrop-blur-xl md:hidden">
            <div className="flex flex-col gap-1">
              <a
                href="#features"
                className="hover:bg-primary/5 rounded-xl px-4 py-3 font-medium text-primary"
                onClick={() => setMobileOpen(false)}
              >
                Özellikler
              </a>
              <a
                href="#pricing"
                className="hover:bg-primary/5 rounded-xl px-4 py-3 font-medium text-primary/80"
                onClick={() => setMobileOpen(false)}
              >
                Fiyatlandırma
              </a>
              <Link
                href="/settings"
                className="bg-primary/15 hover:bg-primary/20 mt-2 rounded-xl px-4 py-3 text-center font-semibold text-primary"
                onClick={() => setMobileOpen(false)}
              >
                Ayarlar
              </Link>
            </div>
          </div>
        </>
      ) : null}
    </nav>
  );
}
