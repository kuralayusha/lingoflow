import { Languages, Moon, Volume2 } from "lucide-react";

export function BentoSection() {
  return (
    <div className="bg-surface-container-lowest px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="grid auto-rows-min grid-cols-1 gap-4 md:auto-rows-[240px] md:grid-cols-12">
          <div className="bento-glow bg-surface-container-high group relative col-span-1 flex min-h-[200px] cursor-default flex-col justify-end overflow-hidden rounded-[2rem] p-6 transition-all duration-500 hover:scale-[1.02] sm:p-8 md:col-span-8 md:min-h-0 md:p-10">
            <div className="absolute top-0 right-0 p-8 transition-transform duration-500 group-hover:-translate-y-2 group-hover:translate-x-2">
              <Languages
                className="text-primary/10 h-16 w-16 md:h-20 md:w-20"
                aria-hidden
                strokeWidth={1.25}
              />
            </div>
            <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold sm:text-3xl">
              Hızlı Çeviri
            </h3>
            <p className="font-body text-on-surface-variant max-w-sm">
              Web sayfalarında saniyeler içinde kaybolmadan anlamı yakalayın.
            </p>
          </div>
          <div className="bento-glow-green bg-tertiary-container group relative col-span-1 flex min-h-[180px] cursor-default flex-col justify-between overflow-hidden rounded-[2rem] p-6 transition-all duration-500 hover:scale-[1.02] sm:p-8 md:col-span-4 md:min-h-0 md:p-10">
            <Volume2
              className="text-tertiary h-10 w-10 transition-transform duration-500 group-hover:scale-110 md:h-12 md:w-12"
              aria-hidden
              strokeWidth={2}
            />
            <div>
              <h3 className="font-headline text-tertiary mb-2 text-2xl font-bold">
                Sesli Telaffuz
              </h3>
              <p className="font-body text-on-tertiary-container/80 text-sm">
                Doğal AI sesleri ile kelimelerin ruhunu duyun.
              </p>
            </div>
          </div>
          <div className="bento-glow border-outline-variant/10 bg-surface-container group relative col-span-1 flex min-h-[180px] cursor-default flex-col justify-between rounded-[2rem] border p-6 transition-all duration-500 hover:scale-[1.02] sm:p-8 md:col-span-4 md:min-h-0 md:p-10">
            <Moon
              className="text-secondary h-10 w-10 transition-transform duration-500 group-hover:rotate-12 md:h-12 md:w-12"
              aria-hidden
              strokeWidth={2}
            />
            <div>
              <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold">
                Karanlık Mod
              </h3>
              <p className="font-body text-on-surface-variant text-sm">
                Gece çalışmaları için göz dostu arayüz.
              </p>
            </div>
          </div>
          <div className="bento-glow bg-surface-bento group relative col-span-1 flex min-h-[200px] cursor-default flex-col justify-end overflow-hidden rounded-[2rem] p-6 transition-all duration-500 hover:scale-[1.02] sm:p-8 md:col-span-8 md:min-h-0 md:p-10">
            <div className="absolute top-10 right-10 flex gap-2">
              <span className="bg-secondary h-2 w-2 rounded-full transition-all group-hover:w-4" />
              <span className="bg-secondary/40 h-2 w-2 rounded-full" />
              <span className="bg-secondary/20 h-2 w-2 rounded-full" />
            </div>
            <h3 className="font-headline text-on-surface mb-2 text-2xl font-bold sm:text-3xl">
              Anlık Senkronizasyon
            </h3>
            <p className="font-body text-on-surface-variant">
              Tüm cihazlarınızda (PC, Tablet, Mobil) kesintisiz deneyim.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
