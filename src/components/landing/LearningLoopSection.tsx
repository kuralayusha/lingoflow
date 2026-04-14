import {
  Check,
  Heart,
  Menu,
  User,
  Users,
  X,
} from "lucide-react";

export function LearningLoopSection() {
  return (
    <div className="relative overflow-hidden px-4 py-16 sm:px-6 sm:py-20 md:px-8 md:py-24">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-12 md:flex-row md:gap-16">
        <div className="flex-1">
          <h2 className="font-headline text-on-surface mb-6 text-2xl leading-tight font-bold sm:mb-8 sm:text-3xl md:text-4xl lg:text-5xl">
            Unutmaya Vaktiniz Olmayacak
          </h2>
          <div className="space-y-8">
            <div className="flex gap-4">
              <div className="bg-tertiary mt-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full">
                <Check
                  className="text-on-tertiary h-3.5 w-3.5"
                  aria-hidden
                  strokeWidth={3}
                />
              </div>
              <div>
                <h4 className="font-headline text-primary mb-1 font-bold">
                  Spaced Repetition
                </h4>
                <p className="font-body text-on-surface-variant">
                  Ebbinghaus Unutma Eğrisi&apos;ne dayalı akıllı hatırlatıcılar
                  ile kelimeleri kalıcı hafızaya aktarın.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="bg-secondary mt-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full">
                <Users
                  className="text-on-secondary h-3.5 w-3.5"
                  aria-hidden
                  strokeWidth={2.5}
                />
              </div>
              <div>
                <h4 className="font-headline text-primary mb-1 font-bold">
                  Collective Intelligence
                </h4>
                <p className="font-body text-on-surface-variant">
                  Milyonlarca kullanıcının ortak öğrenme verilerinden beslenen
                  en güncel bağlamsal örnekler.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="relative flex w-full max-w-sm flex-1 justify-center self-center md:max-w-none">
          <div className="border-surface-container-low animate-float relative h-[min(520px,78vh)] w-full max-w-[17rem] overflow-hidden rounded-[32px] border-[6px] bg-surface-container-highest shadow-2xl sm:max-w-[18rem] sm:rounded-[40px] sm:border-[8px] md:h-[560px] md:w-72 md:max-w-none">
            <div className="bg-surface-container-lowest absolute inset-0 flex flex-col p-6">
              <div className="text-on-surface mb-12 flex items-center justify-between">
                <Menu className="h-5 w-5" aria-hidden strokeWidth={2} />
                <span className="font-headline text-xs font-bold">
                  REPETITION
                </span>
                <User className="h-5 w-5" aria-hidden strokeWidth={2} />
              </div>
              <div className="border-outline-variant/10 bg-surface-container-high flex flex-1 rotate-3 flex-col items-center justify-center rounded-3xl border p-6 text-center shadow-xl transition-transform duration-500 hover:rotate-0">
                <h3 className="font-headline text-on-surface mb-2 text-3xl font-bold">
                  Ephemeral
                </h3>
                <p className="text-secondary mb-6 text-sm italic">
                  Geçici, fani
                </p>
                <p className="text-on-surface-variant text-xs leading-relaxed">
                  &quot;The beauty of a sunset is ephemeral, lasting only a few
                  minutes.&quot;
                </p>
              </div>
              <div className="mt-8 flex justify-between px-4">
                <div className="border-error/50 hover:bg-error/10 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-2 transition-colors">
                  <X className="text-error h-6 w-6" aria-hidden strokeWidth={2} />
                </div>
                <div className="border-tertiary/50 hover:bg-tertiary/10 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-2 transition-colors">
                  <Heart
                    className="text-tertiary h-6 w-6"
                    aria-hidden
                    strokeWidth={2}
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="bg-tertiary/10 absolute -top-10 -right-10 h-64 w-64 rounded-full blur-[80px]" />
        </div>
      </div>
    </div>
  );
}
