import { CloudUpload, Zap } from "lucide-react";
import Link from "next/link";

const chromeHref =
  process.env.NEXT_PUBLIC_EXTENSION_INSTALL_URL?.trim() || "#";

export function HeroSection() {
  return (
    <div className="hero-gradient relative px-8 pb-24 pt-40">
      <div className="mx-auto max-w-7xl text-center">
        <div className="border-outline-variant/10 bg-surface-container-low mb-8 inline-flex items-center gap-2 rounded-full border px-4 py-1.5">
          <span className="bg-tertiary h-2 w-2 rounded-full" />
          <span className="font-label text-primary text-xs uppercase tracking-widest">
            Gördüğünü Anla, Anladığını Unutma.
          </span>
        </div>
        <h1 className="font-headline text-on-surface mb-6 text-5xl leading-[1.1] font-bold tracking-tighter md:text-7xl">
          Dil Öğrenimini{" "}
          <span className="text-secondary italic">Akışa</span> Bırakın
        </h1>
        <p className="font-body text-on-surface-variant mx-auto mb-12 max-w-2xl text-lg leading-relaxed md:text-xl">
          Tarayıcınızda seçtiğiniz her kelime, AI ile anında hayat bulsun.
          Bağlamı anlayan, hafızayı güçlendiren yeni nesil asistanınız.
        </p>
        <div className="flex flex-col items-center justify-center gap-4 md:flex-row">
          <a
            href={chromeHref}
            className="font-headline text-on-secondary-fixed shadow-[0_0_30px_rgba(210,187,255,0.2)] hover:scale-105 animate-pulse-slow rounded-xl bg-gradient-to-r from-secondary to-secondary-gradient-end px-8 py-4 font-bold transition-transform"
          >
            Chrome&apos;a Ücretsiz Ekle
          </a>
          <Link
            href="/settings"
            className="font-headline text-primary border-outline-variant/20 bg-surface-container-high hover:bg-surface-bright rounded-xl border px-8 py-4 font-bold transition-all"
          >
            Ayarları Aç
          </Link>
        </div>

        <div className="relative mx-auto mt-20 max-w-5xl">
          <div className="border-outline-variant/20 bg-surface-container-lowest overflow-hidden rounded-2xl border shadow-2xl">
            <div className="border-outline-variant/10 bg-surface-container flex h-8 items-center gap-2 border-b px-4">
              <div className="bg-error/40 h-2.5 w-2.5 rounded-full" />
              <div className="bg-secondary/40 h-2.5 w-2.5 rounded-full" />
              <div className="bg-tertiary/40 h-2.5 w-2.5 rounded-full" />
            </div>
            <div className="bg-surface/50 relative p-12 text-left">
              <div className="max-w-2xl space-y-4">
                <h2 className="font-headline text-on-surface text-2xl font-bold">
                  The philosophy of language learning...
                </h2>
                <p className="font-body text-on-surface-variant">
                  Language acquisition is not just about memorization. It is
                  about immersion and the{" "}
                  <span className="border-secondary bg-secondary/30 text-secondary border-b-2 px-1">
                    cognitive flow
                  </span>{" "}
                  that happens when you interact with content you actually care
                  about.
                </p>
              </div>
              <div className="glass-panel border-secondary/20 animate-pulse-subtle absolute top-20 right-12 w-72 rounded-2xl border p-6 shadow-2xl md:right-32">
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
                  Bilişsel Akış
                </p>
                <div className="space-y-3">
                  <div className="border-outline-variant/5 bg-surface-container-highest/40 rounded-lg border p-2.5">
                    <p className="font-body text-on-surface text-xs leading-tight">
                      Zihnin bir aktiviteye tam olarak odaklandığı ve bu süreçten
                      keyif aldığı durum.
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
                    Hafızaya Kaydet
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
