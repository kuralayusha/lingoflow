"use client";

import { mapAuthError } from "@/lib/auth-errors";
import { getAppUrl } from "@/lib/app-url";
import { createBrowserClient } from "@/lib/supabase/browser";
import { ArrowLeft, Shield } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createBrowserClient();
      const appUrl = getAppUrl();
      const redirectTo = appUrl ? `${appUrl}/update-password` : undefined;
      const { error: err } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        redirectTo ? { redirectTo } : undefined,
      );
      if (err) {
        setError(mapAuthError(err.message));
        return;
      }
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "İstek gönderilemedi.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full max-w-lg px-1">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-3xl">
        <div className="bg-secondary/10 absolute top-1/2 left-1/2 h-[min(18rem,45vh)] w-[min(18rem,85vw)] -translate-x-1/2 -translate-y-3/4 rounded-full blur-[100px]" />
        <div className="bg-tertiary/5 absolute right-0 bottom-0 h-[min(14rem,35vh)] w-[min(14rem,70vw)] translate-x-1/3 rounded-full blur-[80px]" />
      </div>

      <div className="w-full">
        <section className="glass-card ambient-glow space-y-6 rounded-3xl p-6 md:space-y-8 md:p-8">
          {sent ? (
            <div className="space-y-4 text-center">
              <h2 className="font-headline text-primary text-2xl font-black tracking-tighter">
                Bağlantı gönderildi
              </h2>
              <p className="text-on-surface-variant leading-relaxed">
                E-posta kutunuzu kontrol edin. Mesaj gelmezse spam klasörüne
                bakın.
              </p>
              <Link
                href="/login"
                className="text-secondary hover:text-primary inline-block font-bold"
              >
                Girişe dön
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <h1 className="font-headline text-primary text-3xl font-black tracking-tighter md:text-4xl">
                  Şifrenizi mi unuttunuz?
                </h1>
                <p className="text-on-surface-variant text-base leading-relaxed md:text-lg">
                  Hesabınıza erişmek için kayıtlı e-posta adresinizi girin. Size
                  bir sıfırlama bağlantısı göndereceğiz.
                </p>
              </div>
              <form className="space-y-6" onSubmit={onSubmit}>
                {error ? (
                  <p className="text-error text-sm" role="alert">
                    {error}
                  </p>
                ) : null}
                <div className="space-y-2">
                  <label
                    className="font-label text-on-surface-variant ml-1 text-xs uppercase tracking-widest"
                    htmlFor="forgot-email"
                  >
                    E-posta Adresi
                  </label>
                  <div className="group relative">
                    <input
                      id="forgot-email"
                      className="text-on-surface placeholder:text-outline/50 bg-surface-container-highest w-full rounded-xl border-none px-4 py-4 transition-all outline-none focus:ring-0"
                      placeholder="ornek@lingoflow.ai"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={loading}
                    />
                    <div className="border-tertiary/20 pointer-events-none absolute inset-0 rounded-xl border border-transparent transition-all group-focus-within:border" />
                  </div>
                </div>
                <button
                  className="from-primary to-primary-fixed-dim text-on-primary shadow-primary/10 w-full rounded-xl bg-gradient-to-r py-4 font-bold shadow-lg transition-transform active:scale-95 disabled:opacity-60"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Gönderiliyor…" : "Sıfırlama Bağlantısı Gönder"}
                </button>
              </form>
              <div className="flex items-center justify-center pt-4">
                <Link
                  href="/login"
                  className="text-on-surface-variant hover:text-primary flex items-center gap-2 text-sm font-medium transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Giriş ekranına geri dön
                </Link>
              </div>
            </>
          )}
        </section>

        <div className="mt-6 grid grid-cols-1 gap-4 md:mt-8 md:gap-5">
          <div className="glass-card flex items-start gap-3 rounded-2xl p-4 md:gap-4 md:p-5">
            <div className="text-secondary bg-secondary/10 rounded-lg p-3">
              <Shield className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <h4 className="text-primary font-bold">Güvenli Şifreleme</h4>
              <p className="text-on-surface-variant text-sm">
                Oturum ve şifre sıfırlama bağlantıları güvenli kanallar
                üzerinden iletilir.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
