"use client";

import { mapAuthError } from "@/lib/auth-errors";
import { GitBranch, Globe, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? mapAuthError("invalid login credentials"));
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Giriş yapılamadı. Ayarları kontrol edin.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full min-w-0 max-w-md">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="bg-secondary/10 absolute top-1/2 left-1/2 h-[min(24rem,50vh)] w-[min(24rem,90vw)] -translate-x-1/2 -translate-y-2/3 rounded-full blur-[100px]" />
        <div className="bg-tertiary/5 absolute right-0 bottom-0 h-[min(20rem,45vh)] w-[min(20rem,80vw)] translate-x-1/4 translate-y-1/4 rounded-full blur-[90px]" />
      </div>

      <div className="border-on-surface-variant/10 bg-surface-container-low/40 rounded-[2rem] border-[0.5px] p-6 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] backdrop-blur-[40px] md:p-8">
          <div className="mb-6 text-center md:mb-8">
            <h1 className="font-headline text-primary mb-2 text-3xl font-black tracking-tight">
              Hoş Geldiniz
            </h1>
            <p className="text-on-surface-variant text-sm font-medium">
              Yapay zeka ile dil öğrenme serüvenine devam et.
            </p>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 md:mb-6 md:gap-4">
            <button
              type="button"
              disabled
              title="Yakında"
              className="bg-surface-container-high hover:bg-surface-bright group flex cursor-not-allowed items-center justify-center gap-3 rounded-xl py-3 px-4 opacity-60 transition-all duration-300"
            >
              <Globe className="text-primary h-5 w-5" aria-hidden />
              <span className="text-on-surface-variant group-hover:text-primary text-xs font-bold tracking-widest uppercase">
                Google
              </span>
            </button>
            <button
              type="button"
              disabled
              title="Yakında"
              className="bg-surface-container-high hover:bg-surface-bright group flex cursor-not-allowed items-center justify-center gap-3 rounded-xl py-3 px-4 opacity-60 transition-all duration-300"
            >
              <GitBranch className="text-primary h-5 w-5" aria-hidden />
              <span className="text-on-surface-variant group-hover:text-primary text-xs font-bold tracking-widest uppercase">
                GitHub
              </span>
            </button>
          </div>

          <div className="border-outline-variant/20 mb-5 flex items-center md:mb-6">
            <div className="flex-grow border-t" />
            <span className="text-outline mx-4 flex-shrink text-[10px] font-bold tracking-[0.2em] uppercase">
              veya e-posta
            </span>
            <div className="flex-grow border-t" />
          </div>

          <form className="space-y-4 md:space-y-5" onSubmit={onSubmit}>
            {error ? (
              <p className="text-error font-body text-sm" role="alert">
                {error}
              </p>
            ) : null}

            <div className="space-y-2">
              <label className="text-on-surface-variant ml-1 block text-[11px] font-bold tracking-widest uppercase">
                E-Posta Adresi
              </label>
              <div className="group relative">
                <input
                  className="text-on-surface placeholder:text-on-surface-variant/30 bg-surface-container-highest/50 focus:ring-tertiary/40 w-full rounded-xl border-none py-4 pr-12 pl-5 outline-none transition-all focus:ring-2"
                  placeholder="isim@ornek.com"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                />
                <Mail
                  className="text-on-surface-variant/40 absolute top-1/2 right-4 h-5 w-5 -translate-y-1/2"
                  aria-hidden
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="ml-1 flex items-center justify-between">
                <label className="text-on-surface-variant block text-[11px] font-bold tracking-widest uppercase">
                  Parola
                </label>
                <Link
                  href="/forgot-password"
                  className="text-secondary hover:text-primary text-[10px] font-bold tracking-widest uppercase transition-colors"
                >
                  Şifremi Unuttum
                </Link>
              </div>
              <div className="group relative">
                <input
                  className="text-on-surface placeholder:text-on-surface-variant/30 bg-surface-container-highest/50 focus:ring-tertiary/40 w-full rounded-xl border-none py-4 pr-12 pl-5 outline-none transition-all focus:ring-2"
                  placeholder="••••••••"
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="text-on-surface-variant/40 hover:text-on-surface absolute top-1/2 right-4 -translate-y-1/2"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? "Parolayı gizle" : "Parolayı göster"}
                >
                  {showPw ? (
                    <span className="text-sm font-semibold">Gizle</span>
                  ) : (
                    <span className="text-sm font-semibold">Göster</span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center">
              <input
                className="border-outline-variant bg-surface-container-highest text-secondary focus:ring-secondary/20 h-4 w-4 rounded border"
                id="remember"
                type="checkbox"
              />
              <label
                className="text-on-surface-variant ml-3 cursor-pointer text-sm font-medium select-none"
                htmlFor="remember"
              >
                Beni hatırla
              </label>
            </div>

            <button
              className="font-headline from-primary to-primary-fixed-dim text-on-primary group shadow-primary/20 hover:shadow-primary/30 relative w-full overflow-hidden rounded-xl bg-gradient-to-r py-4 font-bold tracking-tight shadow-[0_8px_24px_rgba(190,198,224,0.2)] transition-all duration-300 active:scale-[0.98] hover:shadow-[0_12px_32px_rgba(190,198,224,0.3)] disabled:opacity-60"
              type="submit"
              disabled={loading}
            >
              <span className="relative z-10">
                {loading ? "Giriş yapılıyor…" : "Giriş Yap"}
              </span>
              <div className="from-transparent via-white/20 to-transparent absolute inset-0 -translate-x-full bg-gradient-to-r transition-transform duration-1000 group-hover:translate-x-full" />
            </button>
          </form>

          <p className="text-on-surface-variant mt-6 text-center text-sm font-medium md:mt-7">
            Hesabın yok mu?{" "}
            <Link
              href="/register"
              className="text-secondary hover:text-primary font-bold transition-colors"
            >
              Kayıt Ol
            </Link>
          </p>
      </div>
    </div>
  );
}
