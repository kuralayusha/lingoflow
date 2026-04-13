export function StatsSection() {
  return (
    <div className="border-outline-variant/10 border-t px-8 py-20">
      <div className="mx-auto max-w-7xl">
        <div className="mb-20 grid grid-cols-1 gap-12 text-center md:grid-cols-3">
          <div>
            <div className="font-headline text-primary mb-2 text-5xl font-extrabold">
              100+
            </div>
            <p className="font-body text-on-surface-variant">Desteklenen Dil</p>
          </div>
          <div>
            <div className="font-headline text-secondary mb-2 text-5xl font-extrabold">
              1M+
            </div>
            <p className="font-body text-on-surface-variant">
              Gerçek Hayat Örneği
            </p>
          </div>
          <div>
            <div className="font-headline text-tertiary mb-2 text-5xl font-extrabold">
              50ms
            </div>
            <p className="font-body text-on-surface-variant">AI Yanıt Hızı</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-12 opacity-50 grayscale transition-all duration-500 hover:grayscale-0">
          <span className="font-headline text-2xl font-bold">Chrome</span>
          <span className="font-headline text-2xl font-bold">Edge</span>
          <span className="font-headline text-2xl font-bold">Brave</span>
          <span className="font-headline text-2xl font-bold">OpenAI</span>
          <span className="font-headline text-2xl font-bold">Supabase</span>
          <span className="font-headline text-2xl font-bold">Google Cloud</span>
        </div>
      </div>
    </div>
  );
}
