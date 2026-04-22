import { cn } from "@/lib/cn";
import { Globe, Terminal } from "lucide-react";
import Link from "next/link";

export function LandingFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        "w-full border-t border-primary/10 bg-surface py-12",
        className,
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row md:px-8">
        <div className="flex flex-col items-center gap-2 md:items-start">
          <div className="font-headline text-lg font-bold text-primary">
            LingoFlow AI
          </div>
          <p className="font-body text-xs text-primary/40">
            Developed with love in Berlin
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-body text-xs sm:gap-8 sm:text-sm">
          <Link
            className="text-primary/40 transition-colors hover:text-tertiary"
            href="/#features"
          >
            Özellikler
          </Link>
          <Link
            className="text-primary/40 transition-colors hover:text-tertiary"
            href="/#pricing"
          >
            Fiyatlandırma
          </Link>
          <Link
            className="text-primary/40 transition-colors hover:text-tertiary"
            href="/terms"
          >
            Şartlar
          </Link>
          <Link
            className="text-primary/40 transition-colors hover:text-tertiary"
            href="/privacy"
          >
            Gizlilik
          </Link>
        </div>
        <div className="flex gap-4">
          <a
            href="#"
            className="text-primary/40 hover:text-secondary transition-colors"
            aria-label="Web"
          >
            <Globe className="h-5 w-5" strokeWidth={2} />
          </a>
          <a
            href="#"
            className="text-primary/40 hover:text-secondary transition-colors"
            aria-label="Geliştirici"
          >
            <Terminal className="h-5 w-5" strokeWidth={2} />
          </a>
        </div>
      </div>
    </footer>
  );
}
