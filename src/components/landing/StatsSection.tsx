export function StatsSection() {
  return (
    <div className="border-outline-variant/10 border-t px-4 py-14 sm:px-6 sm:py-16 md:px-8 md:py-20">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 grid grid-cols-1 gap-10 text-center sm:mb-16 md:mb-20 md:grid-cols-3 md:gap-12">
          <div>
            <div className="font-headline text-primary mb-2 text-4xl font-extrabold sm:text-5xl">
              100+
            </div>
            <p className="font-body text-on-surface-variant">Desteklenen Dil</p>
          </div>
          <div>
            <div className="font-headline text-secondary mb-2 text-4xl font-extrabold sm:text-5xl">
              1M+
            </div>
            <p className="font-body text-on-surface-variant">
              Real-Life Example
            </p>
          </div>
          <div>
            <div className="font-headline text-tertiary mb-2 text-4xl font-extrabold sm:text-5xl">
              50ms
            </div>
            <p className="font-body text-on-surface-variant">AI Response Speed</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 opacity-50 grayscale transition-all duration-500 hover:grayscale-0 sm:gap-10 md:gap-12">
          <span className="font-headline text-lg font-bold sm:text-2xl">Chrome</span>
          <span className="font-headline text-lg font-bold sm:text-2xl">Edge</span>
          <span className="font-headline text-lg font-bold sm:text-2xl">Brave</span>
          <span className="font-headline text-lg font-bold sm:text-2xl">OpenAI</span>
          <span className="font-headline text-lg font-bold sm:text-2xl">Supabase</span>
          <span className="font-headline text-lg font-bold sm:text-2xl">Google Cloud</span>
        </div>
      </div>
    </div>
  );
}
