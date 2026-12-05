import { BarChart3, CloudCheck, Sparkles } from "lucide-react";

export function FeatureCardsSection() {
  return (
    <div className="bg-surface px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-10 text-center sm:mb-16">
          <h2 className="font-headline text-on-surface mb-3 text-2xl font-bold sm:mb-4 sm:text-3xl md:text-4xl">
            Deep Meaning in One Click
          </h2>
          <p className="font-body text-on-surface-variant px-1 text-sm sm:text-base">
            Forget traditional dictionaries and use AI that is
            fully integrated.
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
              Not just translation: the grammatical role of a word in its sentence and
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
              Examples
            </h3>
            <p className="font-body text-on-surface-variant">
              Reinforces how a word is used with 3 different
              real-life scenarios.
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
              Every word you learn is synced to the cloud and added to your
              listelerinize eklenir.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
