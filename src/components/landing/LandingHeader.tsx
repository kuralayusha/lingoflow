"use client";

import { cn } from "@/lib/cn";
import Link from "next/link";
import { useEffect, useState } from "react";

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-500",
        scrolled
          ? "nav-scrolled"
          : "border-b border-transparent bg-transparent backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-8 py-4">
        <Link
          href="/"
          className="font-headline text-xl font-bold tracking-tighter text-primary"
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
        <Link
          href="/settings"
          className="font-headline scale-95 rounded-lg bg-primary px-6 py-2 font-semibold text-on-primary-fixed transition-transform active:scale-90"
        >
          Ayarlar
        </Link>
      </div>
    </nav>
  );
}
