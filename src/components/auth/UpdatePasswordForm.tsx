"use client";

import { mapAuthError } from "@/lib/auth-errors";
import { createBrowserClient } from "@/lib/supabase/browser";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "invalid">(
    "loading",
  );

  useEffect(() => {
    const supabase = createBrowserClient();
    let settled = false;
    const markReady = () => {
      if (!settled) {
        settled = true;
        setStatus("ready");
      }
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") markReady();
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) markReady();
    });
    const t = window.setTimeout(() => {
      if (settled) return;
      void supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) markReady();
        else if (!settled) {
          settled = true;
          setStatus("invalid");
        }
      });
    }, 4000);
    return () => {
      window.clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== password2) {
      setError("Parolalar eşleşmiyor.");
      return;
    }
    if (password.length < 6) {
      setError("Parola en az 6 karakter olmalı.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createBrowserClient();
      const { error: upd } = await supabase.auth.updateUser({ password });
      if (upd) {
        setError(mapAuthError(upd.message));
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Güncellenemedi.");
    } finally {
      setLoading(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-on-surface-variant text-sm">
          Sıfırlama bağlantısı doğrulanıyor…
        </p>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className="mx-auto max-w-md px-2 py-6 text-center md:py-8">
        <p className="text-on-surface-variant mb-4 text-sm">
          Bu bağlantı geçersiz veya süresi dolmuş. Yeni bir sıfırlama isteği
          gönderin.
        </p>
        <Link
          href="/forgot-password"
          className="text-secondary hover:text-primary font-bold"
        >
          Şifremi unuttum
        </Link>
      </div>
    );
  }

  return (
    <div className="relative w-full min-w-0 max-w-md">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[2rem]">
        <div className="bg-secondary/10 absolute top-1/2 left-1/2 h-[min(20rem,48vh)] w-[min(20rem,88vw)] -translate-x-1/2 -translate-y-2/3 rounded-full blur-[100px]" />
      </div>
      <div className="border-on-surface-variant/10 bg-surface-container-low/40 rounded-[2rem] border p-6 backdrop-blur-xl md:p-8">
          <h1 className="font-headline text-primary mb-2 text-2xl font-black">
            Yeni parola
          </h1>
          <p className="text-on-surface-variant mb-6 text-sm">
            Hesabınız için yeni bir parola belirleyin.
          </p>
          <form className="space-y-4" onSubmit={onSubmit}>
            {error ? (
              <p className="text-error text-sm" role="alert">
                {error}
              </p>
            ) : null}
            <div>
              <label className="text-on-surface-variant text-xs font-bold uppercase">
                Yeni parola
              </label>
              <input
                className="text-on-surface bg-surface-container-highest mt-1 w-full rounded-xl border-none px-4 py-3 focus:ring-tertiary/40 focus:ring-2 focus:outline-none"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>
            <div>
              <label className="text-on-surface-variant text-xs font-bold uppercase">
                Parola tekrar
              </label>
              <input
                className="text-on-surface bg-surface-container-highest mt-1 w-full rounded-xl border-none px-4 py-3 focus:ring-tertiary/40 focus:ring-2 focus:outline-none"
                type="password"
                autoComplete="new-password"
                required
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                disabled={loading}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="from-primary to-primary-fixed-dim text-on-primary w-full rounded-xl bg-gradient-to-r py-3 font-bold disabled:opacity-60"
            >
              {loading ? "Kaydediliyor…" : "Parolayı güncelle"}
            </button>
          </form>
          <p className="text-on-surface-variant mt-5 text-center text-sm md:mt-6">
            <Link href="/login" className="text-secondary hover:text-primary">
              Girişe dön
            </Link>
          </p>
      </div>
    </div>
  );
}
