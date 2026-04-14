"use client";

import { useAppChrome } from "@/components/providers/AppChromeProvider";
import { useI18n } from "@/components/providers/I18nProvider";
import {
  Brain,
  Languages,
  LayoutDashboard,
  Library,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

type NavItem = {
  href:
    | "/dashboard"
    | "/library"
    | "/workspace"
    | "/training"
    | "/community"
    | "/settings";
  labelKey:
    | "appSidebar.nav.dashboard"
    | "appSidebar.nav.library"
    | "appSidebar.nav.workspace"
    | "appSidebar.nav.training"
    | "appSidebar.nav.community"
    | "appSidebar.nav.settings";
  Icon: LucideIcon;
};

const navItems: NavItem[] = [
  { href: "/dashboard", labelKey: "appSidebar.nav.dashboard", Icon: LayoutDashboard },
  { href: "/library", labelKey: "appSidebar.nav.library", Icon: Library },
  { href: "/workspace", labelKey: "appSidebar.nav.workspace", Icon: Languages },
  { href: "/training", labelKey: "appSidebar.nav.training", Icon: Brain },
  { href: "/community", labelKey: "appSidebar.nav.community", Icon: Users },
  { href: "/settings", labelKey: "appSidebar.nav.settings", Icon: Settings },
];

const iconClass = "h-[22px] w-[22px] shrink-0";

/** Alt rota (örn. /training/...) iken üst sekmenin aktif sayılması */
function isNavActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href !== "/" && pathname.startsWith(`${href}/`)) return true;
  return false;
}

export function AppSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const { triggerPageRefresh } = useProtectedPageRefresh();
  const { mobileNavOpen, closeMobileNav } = useAppChrome();

  useEffect(() => {
    closeMobileNav();
  }, [pathname, closeMobileNav]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeMobileNav();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileNavOpen, closeMobileNav]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023.98px)");
    if (!mobileNavOpen || !mq.matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileNavOpen]);

  return (
    <>
      <div
        role="presentation"
        aria-hidden={!mobileNavOpen}
        className={`fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm transition-opacity duration-300 lg:hidden ${
          mobileNavOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={closeMobileNav}
      />
      <aside
        id="app-navigation-sidebar"
        className={`fixed top-0 left-0 z-[61] flex h-full max-h-[100dvh] w-[min(17rem,92vw)] flex-col bg-[#0b1326] transition-transform duration-300 ease-out sm:w-64 dark:bg-[#0b1326] lg:z-50 lg:translate-x-0 lg:px-6 lg:py-8 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } px-5 pb-7 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 sm:pb-8 lg:pt-8`}
      >
        <div className="mb-6 flex items-start justify-between gap-3 sm:mb-8 lg:mb-10">
          <div className="min-w-0 flex-1">
            <h1 className="font-headline text-xl font-black tracking-tighter text-[#bec6e0] sm:text-2xl">
              LingoFlow AI
            </h1>
            <p className="mt-1 text-[10px] uppercase tracking-widest text-[#bec6e0]/60 sm:text-xs">
              {t("appSidebar.tagline")}
            </p>
          </div>
          <button
            type="button"
            className="text-[#bec6e0]/90 hover:bg-[#bec6e0]/10 -mr-1 -mt-0.5 shrink-0 rounded-xl p-2.5 transition-colors lg:hidden"
            aria-label={t("appTopBar.closeNavigationAriaLabel")}
            onClick={closeMobileNav}
          >
            <X className="h-6 w-6" aria-hidden strokeWidth={2} />
          </button>
        </div>
        <nav
          className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain sm:space-y-2"
          aria-label={t("appSidebar.navAriaLabel")}
        >
          {navItems.map((item) => {
            const isActive = isNavActive(pathname, item.href);
            const baseClass =
              "flex items-center gap-3 rounded-xl px-3 py-2.5 font-label text-sm transition-colors duration-300 sm:px-4 sm:py-3";
            const Icon = item.Icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                scroll={!isActive}
                onClick={(e) => {
                  if (isActive) {
                    e.preventDefault();
                    triggerPageRefresh();
                  }
                  closeMobileNav();
                }}
                className={`${baseClass} ${
                  isActive
                    ? "relative overflow-hidden bg-[#bec6e0]/5 font-bold text-[#d2bbff] shadow-[inset_-2px_0_0_0_#d2bbff]"
                    : "text-[#bec6e0]/60 hover:bg-[#bec6e0]/5 hover:text-[#bec6e0]"
                }`}
              >
                <Icon className={iconClass} aria-hidden />
                <span className="min-w-0 break-words">{t(item.labelKey)}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
