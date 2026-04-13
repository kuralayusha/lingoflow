"use client";

import { ProtectedPageHeader } from "@/components/app/ProtectedPageHeader";
import { useI18n } from "@/components/providers/I18nProvider";
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Volume2,
  Zap,
} from "lucide-react";
import Link from "next/link";

const WORD_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBARQWjAaqO1OULGfxgzYKwh9uq2KEF2OBG-Hatm8zaYIP3COdzcDhnUAV35y6QUFlIHzmku1gNLMOsXienOYdVDB347p7YIXpPz5dd_WP0qmo1Kymq4EA6rmvG2PvPN6tvN4HUvNf59hyspUZgNZuxPe5LmJ-gYP-rjNb1svo40d2C28Ozxx7mu4UdygCoEuaUOeHCr2HgwBuFv-StYHWXtBcPlGBo63aVpLQKUkEGza3EnYYJmc_CDHkZKgc55J1TzjL3dySHXB-X";

const LEADERS = [
  {
    rank: "01",
    name: "Elena Vance",
    mastery: "Mastery: 2.4k words",
    avatar:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuDI7sl3RzQwkEKDgQ79am60GLbTEUFj9ZDd3h2MqnyaYedspfSk691SiFf5d_EKMdELJ-IIyzZ06SHRgSQp6vZ4ViPc8s5iDco-6aaSWosDiYcmH7OFySdGfhK-xtX9hNT2e7l71QJRZ9vs3aomh6IgrC5FKLHFcSGEi-jdgqhkD-UK5hKprENI4TWtzseC_oX-_5ljfgIs4vmli47HwW6XVcY8ofkwaMYrHYrec8fiPH_-9HzlIhCnZ3npJlyp9YkOUOKcwSMVPOjL",
    highlight: true,
  },
  {
    rank: "02",
    name: "Marcus Thorne",
    mastery: "Mastery: 2.1k words",
    avatar:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuCBAoUwXDr8WgKvPNKfX3yr1OO1xTkQd4fIW4dCzRatusbndXdhzYLJIyzBukPXS0TPbhL5_a-CBCSIMigbrNkLJ7opo6a1S5Kvm7KZgwTNdKy00jZ_bWxWV6E-3RuM3O3iFm7snH1e0B-LzuXUUh9OP22NK4s3v8LoEgpemKiQLmVB1sng4pOvAYO1RzCxdQnL2K-MMD_33dFtck9GMutlAF2MZxIu26vWvelydWVKe66g6WSoi_SQJKbyra9MjmHJnOLV3Xkl5OcY",
    highlight: false,
  },
  {
    rank: "03",
    name: "Akiko Sato",
    mastery: "Mastery: 1.9k words",
    avatar:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAsFn20zLQ7P4iBxZbWCYjay97YxyWwVDT4gex3q1JEERXR39_tspWOi_pt8cc9xPpk7o8VJ5dlbYVcDH74MDHAwKyreNAQOefnIMgDmfHKVq_ZTOo_JObDfYPXZrv5mJQ_Nw1NWb02hb8xG2run5Fa9u8Q0-0jkSR1syuQH-URY-XTEpvl0C1dH36p4ypFscG68btXiFm4B4JbyAxjYU3HItOFD-gCDY3ToirIRz59PHPu9NP1GWUcNcUiapIpL7INr1J3UDfu78rb",
    highlight: false,
  },
] as const;

const TRENDING = [
  { rank: 1, word: "Resilience", searches: "12.4k searches", accent: true },
  { rank: 2, word: "Paradigm", searches: "9.1k searches", accent: false },
  { rank: 3, word: "Ubiquitous", searches: "8.2k searches", accent: false },
  { rank: 4, word: "Synthesis", searches: "7.5k searches", accent: false },
  { rank: 5, word: "Cognitive", searches: "6.8k searches", accent: false },
  { rank: 6, word: "Altruism", searches: "5.2k searches", accent: false },
] as const;

const PACKS = [
  {
    title: "Mülakat İngilizcesi",
    words: "120 WORDS",
    desc: "Master corporate terminology for top-tier interviews.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuAhV6jRiBlPQx-RlypD-TO_nG47CykBJsII156RHXnGhOFdD4EXAg-uAIbv31haign0QV2_4kx1pZWL6i60d_UJcXIQXBIwwCtVfBbChKXnOPUMFiswfYLoqZvU7o8Nc-OSPeaWsgy7CLLQT72OkNY7ghNnHwGNgnTGAM4iCnWDlMtmwstES4bcOscDYd1-ADidf3auOtOzHSPy4lcldVIh_D6_y7aeW8rPZIAUvGiiismFFmqEPAlcE6FaqAB9uvnFmClLbEPA6tEZ",
    badge: "secondary" as const,
    titleHover: "group-hover:text-secondary",
  },
  {
    title: "Almanca A1 Temel Fiiller",
    words: "85 WORDS",
    desc: "Essential verbs for daily German conversation.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBVfxnR7Z_6QQdX_wwt5mzx-jOaRiTF_inzM1hYFFL5_dX5Ke267uFhfCIeUFsR_IOdhOAKVww40VXsO9V-MFDH3M7zq8F7dcNkbA7LAFWJ35JP7OkikpI1DcMcAjAYej7pAx_C4gXVGwOyANoouxysAuGjVJI0vbJiKVw2EbKVw1nEub59AYYeMk7Ap5Qlezwui7VRNP5OerrEX2I_xCiSTWiS2BijD7eSTBR8zvWHdHoxFhpBCeudvd0nsZ191SAoqKd1UDbqMGDy",
    badge: "tertiary" as const,
    titleHover: "group-hover:text-tertiary",
  },
  {
    title: "Tech Terminology",
    words: "240 WORDS",
    desc: "From AI to Blockchain, master the language of the future.",
    image:
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBICys_aEXRHzIDBpg31vD5Zcl1zBcEEnpmKp6Oq8VEalWKihguhVmmIQVoaSVrY6D3FTLgUZgDeq-K_vHmFX4iZomAOdRszZFNzFaNaj7dzhddW3zRn_5-hXg71cnri5KWogkkv4hVQnwCKKcfpI4bs-eODMJz6zuE8NXWLW3Bbrlm2551yhsBjZIogsJK8UFKmnQWADS0ENZwMkVKBhIrBvsQzUJ3q0itdYFjGoxyd27fV6bTcDardWabhfuUdz_Zcq3UWQH5Wo00",
    badge: "primary" as const,
    titleHover: "group-hover:text-primary",
  },
] as const;

const badgeClass = {
  secondary: "bg-secondary/20 text-secondary",
  tertiary: "bg-tertiary/20 text-tertiary",
  primary: "bg-primary/20 text-primary",
} as const;

export default function CommunityPage() {
  const { t } = useI18n();

  return (
    <>
      <ProtectedPageHeader
        marginBottomClass="mb-10"
        title={t("communityPage.title")}
        description={t("communityPage.subtitle")}
      />
      <div className="mx-auto max-w-7xl space-y-12">
        {/* Word of the Day + Leaderboard */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="border-outline-variant/10 group relative overflow-hidden rounded-[2rem] border bg-surface-container-low p-1 lg:col-span-8">
            <div className="absolute inset-0 bg-gradient-to-br from-secondary/10 via-transparent to-transparent opacity-50" />
            <div className="relative flex flex-col items-center gap-8 p-8 md:flex-row md:p-12">
              <div className="flex-1 space-y-6">
                <div className="bg-tertiary-container inline-flex items-center gap-2 rounded-full px-3 py-1">
                  <span className="bg-tertiary h-2 w-2 animate-pulse rounded-full" />
                  <span className="text-on-tertiary-container text-[10px] font-bold tracking-widest uppercase">
                    Daily AI Pick
                  </span>
                </div>
                <div>
                  <h2 className="font-headline text-on-surface mb-2 text-4xl font-black tracking-tight sm:text-5xl">
                    Ephemeral
                  </h2>
                  <p className="text-secondary flex items-center gap-2 font-medium tracking-wide">
                    /əˈfem(ə)rəl/
                    <button
                      type="button"
                      className="text-on-surface-variant hover:text-tertiary transition-colors"
                      aria-label="Sesi çal"
                    >
                      <Volume2 className="h-5 w-5" strokeWidth={2} />
                    </button>
                  </p>
                </div>
                <p className="text-on-surface-variant max-w-md text-base leading-relaxed">
                  Lasting for a very short time; fleeting. The beauty of the
                  sunset was{" "}
                  <span className="text-on-surface italic">ephemeral</span>,
                  vanishing as quickly as it appeared.
                </p>
                <div className="flex flex-wrap gap-4 pt-4">
                  <button
                    type="button"
                    className="from-primary to-primary-fixed-dim text-on-primary flex items-center gap-2 rounded-xl bg-gradient-to-r px-6 py-3 font-bold transition-transform hover:scale-105"
                  >
                    <Plus className="h-4 w-4" aria-hidden strokeWidth={2.5} />
                    Add to Library
                  </button>
                  <button
                    type="button"
                    className="bg-surface-container-highest/50 text-on-surface hover:bg-surface-container-highest rounded-xl px-6 py-3 font-semibold backdrop-blur-md transition-colors"
                  >
                    See Usage Graph
                  </button>
                </div>
              </div>
              <div className="relative h-64 w-full overflow-hidden rounded-3xl shadow-2xl md:w-64 md:shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="Soft morning mist over a calm lake with ethereal light"
                  className="h-full w-full object-cover brightness-75 grayscale-[0.2]"
                  src={WORD_IMG}
                  width={256}
                  height={256}
                />
                <div className="ring-inset ring-white/10 absolute inset-0 rounded-3xl ring-1" />
              </div>
            </div>
          </div>

          <div className="border-outline-variant/10 rounded-[2rem] border bg-surface-container-low p-8 lg:col-span-4">
            <div className="mb-8 flex items-center justify-between">
              <h3 className="font-headline text-on-surface-variant text-xl font-bold tracking-tight">
                Top Learners
              </h3>
              <Award className="text-secondary h-6 w-6" aria-hidden />
            </div>
            <div className="space-y-4">
              {LEADERS.map((l) => (
                <div
                  key={l.rank}
                  className="hover:bg-surface-container flex items-center gap-4 rounded-2xl p-3 transition-colors"
                >
                  <div
                    className={`flex w-6 items-center justify-center font-bold ${l.highlight ? "text-tertiary" : "text-on-surface-variant"}`}
                  >
                    {l.rank}
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={l.name}
                    className="border-outline-variant/20 h-10 w-10 rounded-xl border bg-surface-container-highest object-cover"
                    src={l.avatar}
                    width={40}
                    height={40}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-on-surface text-sm font-bold">{l.name}</p>
                    <p className="text-on-surface-variant text-[10px]">
                      {l.mastery}
                    </p>
                  </div>
                  {l.highlight ? (
                    <div className="bg-tertiary h-2 w-2 shrink-0 rounded-full" />
                  ) : null}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="text-primary hover:text-secondary mt-8 flex w-full items-center justify-center gap-2 py-3 text-sm font-bold transition-colors"
            >
              View Full Rankings
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </section>

        {/* Trending */}
        <section className="space-y-6">
          <div className="flex items-end justify-between px-2">
            <div>
              <h3 className="font-headline text-on-surface text-2xl font-bold tracking-tight">
                Trending Globally
              </h3>
              <p className="text-on-surface-variant mt-1 text-sm leading-relaxed">
                Most searched terms in the last 24 hours
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="border-outline-variant/20 text-on-surface-variant hover:bg-surface-container-high flex h-10 w-10 items-center justify-center rounded-full border transition-colors"
                aria-label="Önceki"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                className="border-outline-variant/20 text-on-surface-variant hover:bg-surface-container-high flex h-10 w-10 items-center justify-center rounded-full border transition-colors"
                aria-label="Sonraki"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TRENDING.map((t) => (
              <div
                key={t.word}
                className="border-transparent hover:border-secondary/20 group w-48 shrink-0 cursor-pointer rounded-2xl border bg-surface-container-high p-5 transition-colors hover:bg-surface-bright"
              >
                <p
                  className={`mb-2 text-[10px] font-bold ${t.accent ? "text-tertiary" : "text-on-surface-variant"}`}
                >
                  #{t.rank} TRENDING
                </p>
                <h4 className="mb-1 text-lg font-bold">{t.word}</h4>
                <p className="text-on-surface-variant text-xs">{t.searches}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Curated packs */}
        <section className="space-y-8">
          <div className="flex items-center justify-between px-2">
            <h3 className="font-headline text-on-surface text-2xl font-bold tracking-tight">
              Curated Flow Packs
            </h3>
            <Link
              href="/library"
              className="text-secondary group flex items-center gap-1 text-sm font-bold"
            >
              Explore All Packs
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {PACKS.map((pack) => (
              <div
                key={pack.title}
                className="bg-surface-container-high group relative aspect-[16/10] cursor-pointer overflow-hidden rounded-3xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={pack.title}
                  className="absolute inset-0 h-full w-full object-cover brightness-[0.4] transition-transform duration-500 group-hover:scale-110 group-hover:brightness-[0.6]"
                  src={pack.image}
                  width={640}
                  height={400}
                />
                <div className="from-background via-background/20 absolute inset-0 bg-gradient-to-t to-transparent" />
                <div className="absolute right-6 top-6 opacity-0 transition-opacity group-hover:opacity-100">
                  <Zap className="h-6 w-6 text-white" aria-hidden />
                </div>
                <div className="absolute bottom-0 left-0 w-full p-6">
                  <span
                    className={`mb-3 inline-block rounded px-2 py-1 text-[10px] font-bold ${badgeClass[pack.badge]}`}
                  >
                    {pack.words}
                  </span>
                  <h4
                    className={`text-on-surface text-xl font-extrabold tracking-tight transition-colors ${pack.titleHover}`}
                  >
                    {pack.title}
                  </h4>
                  <p className="text-on-surface-variant mt-1 text-sm">
                    {pack.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Floating AI status */}
      <div className="border-secondary/20 bg-surface-container-highest fixed bottom-6 right-8 z-50 flex items-center gap-3 rounded-full border px-4 py-3 shadow-2xl backdrop-blur-xl">
        <div className="relative">
          <Sparkles className="text-secondary h-5 w-5 animate-pulse" />
          <span className="bg-tertiary absolute -top-1 -right-1 h-2 w-2 rounded-full" />
        </div>
        <span className="text-on-surface text-xs font-bold">
          LingoFlow Engine: <span className="text-tertiary">OPTIMAL</span>
        </span>
      </div>
    </>
  );
}
