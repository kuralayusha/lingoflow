"use client";

import { mapAuthError } from "@/lib/auth-errors";
import { getAppUrl } from "@/lib/app-url";
import { createBrowserClient } from "@/lib/supabase/browser";
import { CheckCircle2, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  PASSWORD_MIN_LENGTH,
  passwordStrengthScore,
  strengthBarFilledClass,
  strengthLabel,
  strengthLabelClass,
} from "./password-strength";
import { REGISTER_LANGUAGES } from "./register-langs";

export function RegisterForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(["de", "ja"]),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const score = useMemo(() => passwordStrengthScore(password), [password]);

  function toggleLang(code: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!accepted) {
      setError("Devam etmek için koşulları kabul etmelisiniz.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createBrowserClient();
      const appUrl = getAppUrl();
      const { error: signErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: appUrl
            ? `${appUrl}/auth/callback?next=/`
            : undefined,
          data: {
            learning_languages: Array.from(selected),
          },
        },
      });
      if (signErr) {
        setError(mapAuthError(signErr.message));
        return;
      }
      setInfo(
        "Kayıt isteği alındı. E-posta doğrulaması açıksa gelen kutunuzu kontrol edin.",
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Kayıt olunamadı. Ayarları kontrol edin.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full max-w-4xl">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden lg:rounded-xl">
        <div className="bg-secondary/5 absolute top-0 left-0 h-[min(28rem,60vh)] w-[min(28rem,90vw)] -translate-x-1/4 -translate-y-1/4 rounded-full blur-[100px]" />
        <div className="bg-tertiary/5 absolute right-0 bottom-0 h-[min(24rem,50vh)] w-[min(24rem,85vw)] translate-x-1/4 translate-y-1/4 rounded-full blur-[90px]" />
      </div>

      <div className="bg-surface-container-low relative z-10 grid w-full grid-cols-1 overflow-x-hidden rounded-xl shadow-[0_32px_64px_rgba(0,0,0,0.4)] max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-8rem)] lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden">
        <div className="bg-surface-container-high relative hidden min-h-0 flex-col justify-between overflow-y-auto p-6 lg:col-span-5 lg:flex lg:max-h-full lg:p-6 xl:p-7">
          <div className="relative z-10">
            <span className="bg-tertiary-container text-on-tertiary-container mb-4 inline-flex items-center rounded-full px-3 py-1 text-[10px] font-bold tracking-widest uppercase lg:mb-5">
              AI Powered
            </span>
            <h2 className="font-headline text-primary mb-3 text-2xl font-black tracking-tight lg:text-3xl xl:text-4xl">
              Dil Öğreniminin Geleceği.
            </h2>
            <p className="text-on-surface-variant font-body leading-relaxed opacity-80">
              Nöral ağlar ve kişiselleştirilmiş akış algoritmalarıyla ana diliniz
              gibi konuşmaya başlayın.
            </p>
          </div>
          <div className="relative z-10 mt-auto">
            <div className="-space-x-3 mb-4 flex">
              {["A", "B", "C"].map((initial) => (
                <div
                  key={initial}
                  className="border-surface-container-high bg-surface-container flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-bold text-primary"
                >
                  {initial}
                </div>
              ))}
            </div>
            <p className="text-on-surface-variant/60 text-xs font-medium">
              10,000+ kullanıcı akışa katıldı.
            </p>
          </div>
          <div className="from-primary/5 pointer-events-none absolute inset-0 bg-gradient-to-br to-transparent" />
          <div
            className="pointer-events-none absolute top-0 right-0 h-full w-full opacity-20"
            style={{
              backgroundImage:
                "radial-gradient(circle at 100% 0%, #bec6e0 0%, transparent 50%)",
            }}
          />
        </div>

        <div className="bg-surface-container-low/90 relative flex min-h-0 flex-col overflow-hidden p-5 backdrop-blur-[32px] md:p-5 lg:col-span-7 lg:max-h-full lg:p-6 xl:p-7">
          <form
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            onSubmit={onSubmit}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain pr-0.5 md:gap-4 lg:gap-3 xl:gap-4">
            {error ? (
              <p className="text-error font-body shrink-0 text-sm" role="alert">
                {error}
              </p>
            ) : null}
            {info ? (
              <p className="text-tertiary font-body shrink-0 text-sm" role="status">
                {info}
              </p>
            ) : null}

            <div className="shrink-0 space-y-3 md:space-y-4" id="step-1">
              <header>
                <h1 className="font-headline text-primary mb-0.5 text-xl font-black tracking-tight md:text-2xl xl:text-3xl">
                  Yeni Hesap Oluştur
                </h1>
                <p className="text-on-surface-variant text-xs font-medium md:text-sm">
                  Adım 1 / 2: Hesap Bilgileri
                </p>
              </header>
              <div className="space-y-3 md:space-y-4">
                <div className="group">
                  <label className="text-on-surface-variant mb-2 ml-1 block text-[10px] font-bold tracking-widest uppercase">
                    E-posta Adresi
                  </label>
                  <div className="relative">
                    <Mail className="text-on-surface-variant/40 absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2" />
                    <input
                      className="text-on-surface placeholder:text-on-surface-variant/30 bg-surface-container-highest focus:ring-tertiary/20 w-full rounded-xl border-none py-3 pr-4 pl-12 transition-all focus:ring-2 focus:outline-none md:py-3.5"
                      placeholder="isim@example.com"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={loading}
                    />
                  </div>
                </div>
                <div className="group">
                  <label className="text-on-surface-variant mb-2 ml-1 block text-[10px] font-bold tracking-widest uppercase">
                    Şifre
                  </label>
                  <div className="relative">
                    <Lock className="text-on-surface-variant/40 absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2" />
                    <input
                      className="text-on-surface placeholder:text-on-surface-variant/30 bg-surface-container-highest focus:ring-tertiary/20 w-full rounded-xl border-none py-3 pr-4 pl-12 transition-all focus:ring-2 focus:outline-none md:py-3.5"
                      placeholder="••••••••"
                      type="password"
                      required
                      minLength={PASSWORD_MIN_LENGTH}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading}
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-1 px-1 md:mt-2.5">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={
                          i < score
                            ? `${strengthBarFilledClass(score)} h-1.5 min-w-0 flex-1 rounded-full transition-colors`
                            : "bg-surface-container-highest h-1.5 min-w-0 flex-1 rounded-full"
                        }
                      />
                    ))}
                    <span
                      className={`ml-2 text-[10px] font-bold tracking-tighter uppercase transition-colors ${strengthLabelClass(score)}`}
                    >
                      {score === 0 ? "—" : strengthLabel(score)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="min-h-0 shrink-0 space-y-3 md:space-y-4" id="step-2">
              <header className="shrink-0">
                <h3 className="font-headline text-primary text-base font-bold tracking-tight md:text-lg">
                  Hangi dilleri öğrenmek istersiniz?
                </h3>
                <p className="text-on-surface-variant text-[11px] font-medium md:text-xs">
                  Birden fazla seçim yapabilirsiniz.
                </p>
              </header>
              <div className="grid min-h-0 grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 lg:gap-2">
                {REGISTER_LANGUAGES.map((lang) => {
                  const on = selected.has(lang.code);
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => toggleLang(lang.code)}
                      className={`border-outline-variant/10 bg-surface-container-highest/50 hover:bg-surface-bright group relative flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border p-2.5 transition-all active:scale-95 sm:gap-1 sm:p-3 lg:p-2.5 ${
                        on ? "border-tertiary/20" : ""
                      }`}
                    >
                      {on ? (
                        <div className="absolute top-1 right-1">
                          <CheckCircle2 className="text-tertiary h-4 w-4" />
                        </div>
                      ) : null}
                      <span className="text-xl sm:text-2xl">{lang.flag}</span>
                      <span
                        className={`text-xs font-bold ${
                          on
                            ? "text-primary"
                            : "text-on-surface-variant group-hover:text-primary"
                        }`}
                      >
                        {lang.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="shrink-0 space-y-1.5 pt-1 md:pt-2">
                <label className="group flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    className="peer border-none bg-surface-container-highest text-tertiary focus:ring-0 focus:ring-offset-0"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                  />
                  <span className="text-on-surface-variant/70 text-xs leading-relaxed font-medium">
                    <Link href="#" className="text-primary hover:underline">
                      Kullanım Koşulları
                    </Link>
                    &apos;nı ve{" "}
                    <Link href="#" className="text-primary hover:underline">
                      Gizlilik Politikası
                    </Link>
                    &apos;nı okudum ve kabul ediyorum.
                  </span>
                </label>
              </div>
            </div>
            </div>

            <div className="flex shrink-0 flex-col gap-2 border-t border-outline-variant/10 bg-surface-container-low/95 pt-3 md:gap-2.5 md:pt-3">
              <button
                type="submit"
                disabled={loading}
                className="font-headline from-primary to-primary-fixed-dim text-on-primary w-full rounded-xl bg-gradient-to-r py-3 font-black shadow-[0_12px_24px_rgba(190,198,224,0.2)] transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-60 md:py-3.5"
              >
                {loading ? "Kaydediliyor…" : "Kayıt Ol"}
              </button>
              <div className="text-on-surface-variant/40 flex items-center justify-center gap-2 text-xs font-bold tracking-widest uppercase">
                Zaten bir hesabınız var mı?
                <Link
                  href="/login"
                  className="text-secondary hover:text-primary font-black transition-colors"
                >
                  Giriş Yap
                </Link>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
