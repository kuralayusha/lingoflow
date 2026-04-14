"use client";

import { useAppChrome } from "@/components/providers/AppChromeProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import { cn } from "@/lib/cn";
import { useProfile } from "@/components/providers/ProfileProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, ChevronDown, LogOut, Menu, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

function avatarLetter(displayName: string): string {
  const c = displayName.trim().charAt(0);
  return c ? c.toUpperCase() : "?";
}

export function AppTopBar() {
  const router = useRouter();
  const { profile, refresh } = useProfile();
  const { t } = useI18n();
  const { mobileNavOpen, toggleMobileNav } = useAppChrome();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(e: PointerEvent) {
      const el = wrapRef.current;
      if (el && !el.contains(e.target as Node)) closeMenu();
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen, closeMenu]);

  async function performLogout() {
    setLogoutLoading(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      const d = (await res.json()) as { ok?: boolean };
      if (!res.ok || !d.ok) {
        return;
      }
      setLogoutConfirmOpen(false);
      setMenuOpen(false);
      await refresh();
      router.replace("/login");
      router.refresh();
    } finally {
      setLogoutLoading(false);
    }
  }

  return (
    <>
      <header className="fixed top-0 right-0 left-0 z-50 flex h-[4.5rem] items-center justify-between bg-[#0b1326]/80 px-4 backdrop-blur-xl sm:h-20 sm:px-6 lg:left-64 lg:px-10">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
          <button
            type="button"
            className={cn(
              "text-[#bec6e0]/90 hover:bg-[#bec6e0]/10 -ml-1 shrink-0 rounded-xl p-2.5 transition-colors lg:hidden",
              mobileNavOpen &&
                "max-lg:pointer-events-none max-lg:opacity-0 max-lg:select-none",
            )}
            aria-expanded={mobileNavOpen}
            aria-controls="app-navigation-sidebar"
            aria-hidden={mobileNavOpen}
            tabIndex={mobileNavOpen ? -1 : 0}
            aria-label={
              mobileNavOpen
                ? t("appTopBar.closeNavigationAriaLabel")
                : t("appTopBar.openNavigationAriaLabel")
            }
            onClick={toggleMobileNav}
          >
            {mobileNavOpen ? (
              <X className="h-6 w-6" aria-hidden strokeWidth={2} />
            ) : (
              <Menu className="h-6 w-6" aria-hidden strokeWidth={2} />
            )}
          </button>
          {/* Üst çubuk araması geçici kapalı
          {suppressTopBarSearch ? null : (
            <div className="group relative w-full max-w-md">
              <Search
                className="text-[#bec6e0]/40 group-focus-within:text-tertiary pointer-events-none absolute top-1/2 left-3 h-[22px] w-[22px] -translate-y-1/2 transition-colors"
                aria-hidden
                strokeWidth={2}
              />
              <input
                type="search"
                placeholder={t("appTopBar.searchPlaceholder")}
                className="focus:ring-tertiary/50 w-full rounded-full border-none bg-surface-container-high py-2.5 pr-4 pl-11 text-sm text-on-surface placeholder:text-[#bec6e0]/40 transition-all focus:ring-2"
                aria-label={t("appTopBar.searchAriaLabel")}
              />
            </div>
          )}
          */}
        </div>
        <div className="flex shrink-0 items-center gap-3 sm:gap-6">
          <button
            type="button"
            className="relative p-1.5 text-[#bec6e0]/40 transition-colors hover:text-[#4ae176] sm:p-2"
            aria-label={t("appTopBar.notificationsAriaLabel")}
          >
            <Bell className="h-[22px] w-[22px]" aria-hidden strokeWidth={2} />
            <span className="bg-tertiary absolute top-2 right-2 h-2 w-2 rounded-full" />
          </button>
          <div
            className="border-outline-variant/20 relative min-w-0 border-l pl-3 sm:pl-6"
            ref={wrapRef}
          >
            {profile.loading ? (
              <div className="flex items-center gap-3">
                <Skeleton className="hidden h-4 w-28 sm:block" aria-hidden />
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" aria-hidden />
              </div>
            ) : profile.error ? (
              <span className="text-error max-w-[10rem] truncate text-xs">
                {profile.error}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  id={menuId}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-controls="user-account-menu"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="text-on-surface flex max-w-[min(14rem,55vw)] items-center gap-1.5 rounded-lg py-1 pr-0.5 pl-0.5 text-left text-xs font-medium text-[#bec6e0] transition-colors hover:bg-[#bec6e0]/10 sm:max-w-[min(16rem,40vw)] sm:gap-2 sm:pr-1 sm:pl-1 sm:text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {profile.displayName}
                  </span>
                  <div
                    className="from-secondary/40 to-tertiary/30 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-[#0b1326]"
                    aria-hidden
                  >
                    {avatarLetter(profile.displayName)}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#bec6e0]/70 transition-transform ${menuOpen ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {menuOpen ? (
                  <div
                    id="user-account-menu"
                    role="menu"
                    aria-labelledby={menuId}
                    className="border-outline-variant/20 absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border bg-[#0f1a32] py-2 shadow-[0_16px_48px_rgba(0,0,0,0.45)]"
                  >
                    <div
                      role="none"
                      className="border-outline-variant/15 border-b px-4 py-3"
                    >
                      <p className="text-on-surface-variant mb-1 text-[10px] font-bold tracking-widest uppercase">
                        {t("appTopBar.sessionLabel")}
                      </p>
                      <p className="text-on-surface break-all text-sm font-medium text-[#bec6e0]">
                        {profile.email ?? "—"}
                      </p>
                      {profile.name ? (
                        <p className="text-on-surface-variant mt-2 text-xs">
                          {t("appTopBar.displayNameLabel", { name: profile.name })}
                        </p>
                      ) : null}
                    </div>
                    <div className="p-2">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setLogoutConfirmOpen(true);
                          setMenuOpen(false);
                        }}
                        className="text-error hover:bg-error/10 flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-bold transition-colors"
                      >
                        <LogOut className="h-4 w-4 shrink-0" aria-hidden />
                        {t("appTopBar.logoutButton")}
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </header>

      {logoutConfirmOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => !logoutLoading && setLogoutConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="border-outline-variant/20 bg-surface-container-low w-full max-w-sm rounded-2xl border p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="logout-confirm-title"
              className="font-headline text-on-surface mb-2 text-lg font-bold"
            >
              {t("appTopBar.logoutDialog.title")}
            </h2>
            <p className="text-on-surface-variant mb-6 text-sm leading-relaxed">
              {t("appTopBar.logoutDialog.description")}
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={logoutLoading}
                className="text-on-surface-variant hover:bg-on-surface/5 rounded-xl px-4 py-3 text-sm font-bold transition-colors disabled:opacity-50"
                onClick={() => setLogoutConfirmOpen(false)}
              >
                {t("appTopBar.logoutDialog.cancel")}
              </button>
              <button
                type="button"
                disabled={logoutLoading}
                className="bg-error text-on-error hover:brightness-110 rounded-xl px-4 py-3 text-sm font-bold transition-all disabled:opacity-50"
                onClick={() => void performLogout()}
              >
                {logoutLoading
                  ? t("appTopBar.logoutDialog.confirmLoading")
                  : t("appTopBar.logoutDialog.confirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
