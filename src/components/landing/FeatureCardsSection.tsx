import { BarChart3, CloudCheck, Sparkles } from "lucide-react";

export function FeatureCardsSection() {
  return (
    <div className="bg-surface px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 text-center sm:mb-16">
          <h2 className="font-headline text-on-surface mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl md:text-4xl">
            Tek Tıkla Derinlemesine Anlam
          </h2>
          <p className="font-body text-on-surface-variant px-1 text-sm sm:text-base">
            Geleneksel sözlükleri unutun, yapay zeka ile tam entegrasyonu
            yaşayın.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-4 rounded-3xl p-6 transition-all duration-500 hover:-translate-y-2 sm:gap-6 sm:p-8">
            <div className="bg-secondary/10 flex h-12 w-12 items-center justify-center rounded-2xl">
              <BarChart3
                className="text-secondary h-6 w-6"
                aria-hidden
                strokeWidth={2}
              />
            </div>
            <h3 className="font-headline text-on-surface text-2xl font-bold">
              Analiz
            </h3>
            <p className="font-body text-on-surface-variant">
              Sadece çeviri değil, kelimenin cümle içindeki gramer yapısını ve
              tonunu derinlemesine analiz eder.
            </p>
          </div>
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-4 rounded-3xl p-6 transition-all duration-500 hover:-translate-y-2 sm:gap-6 sm:p-8">
            <div className="bg-tertiary/10 flex h-12 w-12 items-center justify-center rounded-2xl">
              <Sparkles
                className="text-tertiary h-6 w-6"
                aria-hidden
                strokeWidth={2}
              />
            </div>
            <h3 className="font-headline text-on-surface text-2xl font-bold">
              Örnekleme
            </h3>
            <p className="font-body text-on-surface-variant">
              Hergün gerçek hayattan alınan 3 farklı senaryo ile kelimenin
              kullanım alanlarını pekiştirir.
            </p>
          </div>
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-4 rounded-3xl p-6 transition-all duration-500 hover:-translate-y-2 sm:gap-6 sm:p-8">
            <div className="bg-primary/10 flex h-12 w-12 items-center justify-center rounded-2xl">
              <CloudCheck
                className="text-primary h-6 w-6"
                aria-hidden
                strokeWidth={2}
              />
            </div>
            <h3 className="font-headline text-on-surface text-2xl font-bold">
              Kaydetme
            </h3>
            <p className="font-body text-on-surface-variant">
              Öğrendiğiniz her kelime anında buluta senkronize edilir ve çalışma
              listelerinize eklenir.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
