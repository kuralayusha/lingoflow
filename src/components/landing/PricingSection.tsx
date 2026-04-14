import { CheckCircle2, XCircle } from "lucide-react";

export function PricingSection() {
  return (
    <div className="bg-surface-container-lowest px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 text-center sm:mb-16">
          <h2 className="font-headline text-on-surface mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl md:text-4xl">
            Gelişiminize Uygun Planlar
          </h2>
          <p className="font-body text-on-surface-variant px-1 text-sm sm:text-base">
            Dil yolculuğunuzda ihtiyacınız olan tüm araçlar burada.
          </p>
        </div>
        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2 md:gap-8">
          <div className="border-outline-variant/10 bg-surface-container-low hover:border-outline-variant/30 flex flex-col rounded-[2rem] border p-6 transition-all duration-500 sm:rounded-[2.5rem] sm:p-8 md:p-10">
            <h3 className="font-headline text-on-surface mb-2 text-xl font-bold">
              Free
            </h3>
            <div className="font-headline text-on-surface mb-8 text-4xl font-extrabold">
              ₺0
              <span className="text-on-surface-variant text-sm font-normal">
                /ay
              </span>
            </div>
            <ul className="mb-10 flex-1 space-y-4">
              <li className="text-on-surface-variant flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2}
                />
                Günde 20 Kelime Çevirisi
              </li>
              <li className="text-on-surface-variant flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2}
                />
                Standart AI Analizi
              </li>
              <li className="text-on-surface-variant flex items-center gap-3 opacity-40">
                <XCircle
                  className="text-on-surface-variant h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2}
                />
                Mobil Senkronizasyon
              </li>
            </ul>
            <button
              type="button"
              className="text-primary border-outline-variant hover:bg-surface-container-high w-full rounded-xl border py-4 font-bold transition-all"
            >
              Ücretsiz Başla
            </button>
          </div>
          <div className="border-secondary bg-surface-container-high relative flex flex-col rounded-[2rem] border-2 p-6 shadow-[0_0_40px_rgba(210,187,255,0.1)] transition-all duration-500 hover:scale-[1.02] hover:shadow-[0_0_50px_rgba(210,187,255,0.2)] sm:rounded-[2.5rem] sm:p-8 md:p-10">
            <div className="bg-secondary text-on-secondary-fixed absolute top-0 left-1/2 -translate-x-1/2 -translate-y-4 rounded-full px-4 py-1 text-xs font-bold tracking-wider uppercase">
              En Popüler
            </div>
            <h3 className="font-headline text-on-surface mb-2 text-xl font-bold">
              Pro
            </h3>
            <div className="font-headline text-on-surface mb-8 text-4xl font-extrabold">
              ₺149
              <span className="text-on-surface-variant text-sm font-normal">
                /ay
              </span>
            </div>
            <ul className="mb-10 flex-1 space-y-4">
              <li className="text-on-surface flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2.5}
                />
                Sınırsız Kelime Çevirisi
              </li>
              <li className="text-on-surface flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2.5}
                />
                GPT-4 Destekli Derin Analiz
              </li>
              <li className="text-on-surface flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2.5}
                />
                Tam Mobil Erişim
              </li>
              <li className="text-on-surface flex items-center gap-3">
                <CheckCircle2
                  className="text-tertiary h-5 w-5 shrink-0"
                  aria-hidden
                  strokeWidth={2.5}
                />
                PDF &amp; Kindle Dışa Aktarma
              </li>
            </ul>
            <button
              type="button"
              className="bg-secondary text-on-secondary-fixed shadow-[0_4px_20px_rgba(210,187,255,0.3)] w-full rounded-xl py-4 font-bold transition-transform hover:scale-[1.02]"
            >
              Pro&apos;ya Geç
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
