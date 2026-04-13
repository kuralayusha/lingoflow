import { BarChart3, CloudCheck, Sparkles } from "lucide-react";

export function FeatureCardsSection() {
  return (
    <div className="bg-surface px-8 py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-16 text-center">
          <h2 className="font-headline text-on-surface mb-4 text-4xl font-bold">
            Tek Tıkla Derinlemesine Anlam
          </h2>
          <p className="font-body text-on-surface-variant">
            Geleneksel sözlükleri unutun, yapay zeka ile tam entegrasyonu
            yaşayın.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-6 rounded-3xl p-8 transition-all duration-500 hover:-translate-y-2">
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
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-6 rounded-3xl p-8 transition-all duration-500 hover:-translate-y-2">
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
          <div className="group bg-surface-container-low hover:bg-surface-container-high flex flex-col gap-6 rounded-3xl p-8 transition-all duration-500 hover:-translate-y-2">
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
