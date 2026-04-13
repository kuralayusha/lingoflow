import {
  BookOpen,
  CheckCircle2,
  Flame,
  Medal,
  PlusCircle,
  Search,
  Zap,
} from "lucide-react";

export default function DashboardPage() {
  return (
    <>
      {/* Welcome Header */}
      <div className="mb-10 flex items-end justify-between">
        <div>
          <h2 className="font-headline text-on-surface mb-2 text-4xl font-black tracking-tight">
            Cognitive Core
          </h2>
          <p className="font-body text-on-surface-variant">
            Welcome back, Alex. Your neural pathways are primed for acquisition.
          </p>
        </div>
        <div className="border-outline-variant/10 bg-surface-container-low flex items-center gap-2 rounded-full border px-4 py-2">
          <span className="bg-tertiary h-2 w-2 rounded-full" />
          <span className="text-tertiary text-xs font-bold tracking-wider uppercase">
            System Live
          </span>
        </div>
      </div>

      {/* Top Stats Bento */}
      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-4">
        <div className="glass-panel-shimmer shimmer-card group relative overflow-hidden rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="flex h-full flex-col justify-between">
            <div className="flex items-start justify-between">
              <BookOpen
                className="text-primary/40 h-7 w-7"
                aria-hidden
                strokeWidth={2}
              />
              <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
                Volume
              </span>
            </div>
            <div className="mt-4">
              <p className="font-headline text-on-surface text-3xl font-black">
                1,248
              </p>
              <p className="text-on-surface-variant mt-1 text-xs">
                Total Words Indexed
              </p>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group flex items-center justify-between rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div>
            <p className="text-tertiary/60 mb-1 text-[10px] font-bold tracking-widest uppercase">
              Mastery
            </p>
            <p className="font-headline text-tertiary text-3xl font-black">842</p>
            <p className="text-on-surface-variant mt-1 text-xs">
              Fluent Retention
            </p>
          </div>
          <div className="relative h-16 w-16">
            <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 64 64">
              <circle
                className="text-surface-container-highest"
                cx="32"
                cy="32"
                r="28"
                fill="transparent"
                stroke="currentColor"
                strokeWidth="4"
              />
              <circle
                className="text-tertiary"
                cx="32"
                cy="32"
                r="28"
                fill="transparent"
                stroke="currentColor"
                strokeDasharray="175"
                strokeDashoffset="52"
                strokeWidth="4"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[10px] font-bold">67%</span>
            </div>
          </div>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="mb-4 flex items-start justify-between">
            <Flame
              className="text-secondary h-7 w-7 fill-secondary/20"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-secondary/60 text-[10px] font-bold tracking-widest uppercase">
              Consistency
            </span>
          </div>
          <p className="font-headline text-on-surface text-3xl font-black">
            12 Days
          </p>
          <p className="text-on-surface-variant mt-1 text-xs">Daily Flow Streak</p>
        </div>

        <div className="glass-panel-shimmer shimmer-card group rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]">
          <div className="mb-4 flex items-start justify-between">
            <Medal
              className="text-primary h-7 w-7"
              aria-hidden
              strokeWidth={2}
            />
            <span className="text-primary/60 text-[10px] font-bold tracking-widest uppercase">
              Status
            </span>
          </div>
          <p className="font-headline text-on-surface truncate text-xl font-black">
            Dil Gezgini
          </p>
          <p className="text-on-surface-variant mt-1 text-xs">Language Voyager</p>
        </div>
      </div>

      {/* Main Bento Grid Section */}
      <div className="grid grid-cols-12 gap-8">
        {/* Daily Activity Chart */}
        <div className="col-span-12 overflow-hidden rounded-[1.5rem] bg-surface-container-low p-8 lg:col-span-8">
          <div className="mb-10 flex items-center justify-between">
            <div>
              <h3 className="font-headline text-on-surface text-lg font-bold">
                Cognitive Activity
              </h3>
              <p className="text-on-surface-variant text-sm">
                Last 7 days search &amp; learning volume
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="bg-surface-container-high text-primary-fixed hover:bg-surface-bright rounded-lg px-3 py-1.5 text-xs font-bold transition-colors"
              >
                Week
              </button>
              <button
                type="button"
                className="text-on-surface-variant hover:text-on-surface rounded-lg bg-transparent px-3 py-1.5 text-xs font-bold transition-colors"
              >
                Month
              </button>
            </div>
          </div>
          <div className="relative flex h-64 w-full items-end justify-between px-4 pb-4">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between opacity-5">
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
              <div className="border-on-surface w-full border-t" />
            </div>
            {[
              { h: "40%", label: "MON", highlight: false },
              { h: "65%", label: "TUE", highlight: false },
              { h: "45%", label: "WED", highlight: false },
              { h: "90%", label: "THU", highlight: true },
              { h: "70%", label: "FRI", highlight: false },
              { h: "55%", label: "SAT", highlight: false },
              { h: "30%", label: "SUN", highlight: false },
            ].map((bar) => (
              <div
                key={bar.label}
                className="flex h-full min-h-0 flex-1 flex-col items-center justify-end gap-4"
              >
                <div
                  className={`relative w-12 rounded-t-lg group ${bar.highlight ? "bg-tertiary/40" : "bg-surface-container-highest"}`}
                  style={{ height: bar.h }}
                >
                  <div
                    className={`absolute inset-0 rounded-t-lg transition-opacity ${bar.highlight ? "bg-tertiary opacity-40 group-hover:opacity-100" : "bg-primary/20 opacity-0 group-hover:opacity-100"}`}
                  />
                </div>
                <span
                  className={`text-[10px] font-bold ${bar.highlight ? "text-tertiary" : "text-on-surface-variant"}`}
                >
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Training Card */}
        <div className="from-secondary-container group shadow-secondary/10 relative col-span-12 flex flex-col justify-between overflow-hidden rounded-[1.5rem] bg-gradient-to-br to-[#060e20] p-8 shadow-2xl lg:col-span-4">
          <div className="bg-secondary/10 absolute top-0 right-0 h-32 w-32 -translate-y-1/2 translate-x-1/2 blur-3xl" />
          <div>
            <h3 className="font-headline text-on-secondary-container mb-2 text-3xl leading-tight font-black">
              Ready for a flow?
            </h3>
            <p className="font-body text-secondary/60 max-w-[200px] text-sm">
              Dive into a rapid acquisition session to solidify your 24-hour
              retention.
            </p>
          </div>
          <button
            type="button"
            className="text-on-secondary bg-secondary group-hover:bg-secondary-fixed mt-8 flex items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all duration-300"
          >
            <Zap className="h-5 w-5" aria-hidden strokeWidth={2} />
            Start 5-min Practice
          </button>
        </div>

        {/* Recent Activity Feed */}
        <div className="col-span-12 rounded-[1.5rem] bg-surface-container-low p-8 lg:col-span-12">
          <div className="mb-8 flex items-center justify-between">
            <h3 className="font-headline text-on-surface text-lg font-bold">
              Neural Feed
            </h3>
            <button
              type="button"
              className="text-primary hover:text-secondary text-xs font-bold transition-colors"
            >
              View All Archive
            </button>
          </div>
          <div className="space-y-4">
            <div className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors">
              <div className="flex items-center gap-4">
                <div className="bg-tertiary/10 text-tertiary flex h-10 w-10 items-center justify-center rounded-full">
                  <PlusCircle className="h-5 w-5" aria-hidden strokeWidth={2} />
                </div>
                <div>
                  <p className="text-on-surface text-sm font-bold">
                    Added &apos;Ephemeral&apos; to your list
                  </p>
                  <p className="text-on-surface-variant text-xs">
                    New vocabulary acquisition
                  </p>
                </div>
              </div>
              <span className="text-on-surface-variant group-hover:text-tertiary text-xs font-medium transition-colors">
                2 hours ago
              </span>
            </div>
            <div className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors">
              <div className="flex items-center gap-4">
                <div className="bg-secondary/10 text-secondary flex h-10 w-10 items-center justify-center rounded-full">
                  <CheckCircle2 className="h-5 w-5" aria-hidden strokeWidth={2} />
                </div>
                <div>
                  <p className="text-on-surface text-sm font-bold">
                    Completed &apos;Verbs&apos; training
                  </p>
                  <p className="text-on-surface-variant text-xs">
                    Daily objective attained
                  </p>
                </div>
              </div>
              <span className="text-on-surface-variant group-hover:text-secondary text-xs font-medium transition-colors">
                Yesterday
              </span>
            </div>
            <div className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors">
              <div className="flex items-center gap-4">
                <div className="bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-full">
                  <Medal className="h-5 w-5" aria-hidden strokeWidth={2} />
                </div>
                <div>
                  <p className="text-on-surface text-sm font-bold">
                    Promoted to &apos;Dil Gezgini&apos;
                  </p>
                  <p className="text-on-surface-variant text-xs">
                    Rank milestone reached
                  </p>
                </div>
              </div>
              <span className="text-on-surface-variant group-hover:text-primary text-xs font-medium transition-colors">
                2 days ago
              </span>
            </div>
            <div className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors">
              <div className="flex items-center gap-4">
                <div className="bg-tertiary/10 text-tertiary flex h-10 w-10 items-center justify-center rounded-full">
                  <Search className="h-5 w-5" aria-hidden strokeWidth={2} />
                </div>
                <div>
                  <p className="text-on-surface text-sm font-bold">
                    Mastered 5 Technical Terms
                  </p>
                  <p className="text-on-surface-variant text-xs">
                    High complexity recognition active
                  </p>
                </div>
              </div>
              <span className="text-on-surface-variant group-hover:text-tertiary text-xs font-medium transition-colors">
                3 days ago
              </span>
            </div>
            <div className="bg-surface-container-highest/40 hover:bg-surface-container-highest group flex items-center justify-between rounded-2xl p-4 transition-colors">
              <div className="flex items-center gap-4">
                <div className="bg-secondary/10 text-secondary flex h-10 w-10 items-center justify-center rounded-full">
                  <Zap className="h-5 w-5" aria-hidden strokeWidth={2} />
                </div>
                <div>
                  <p className="text-on-surface text-sm font-bold">
                    Daily Flow Streak: 10 Days
                  </p>
                  <p className="text-on-surface-variant text-xs">
                    Neural consistency badge earned
                  </p>
                </div>
              </div>
              <span className="text-on-surface-variant group-hover:text-secondary text-xs font-medium transition-colors">
                4 days ago
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
