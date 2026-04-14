"use client";

import { useI18n } from "@/components/providers/I18nProvider";
import {
  Brain,
  Languages,
  LayoutDashboard,
  Library,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";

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

  return (
    <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-[#0b1326] px-6 py-8 shadow-[0_0_64px_rgba(210,187,255,0.06)] dark:bg-[#0b1326]">
      <div className="mb-10">
        <h1 className="font-headline text-2xl font-black tracking-tighter text-[#bec6e0]">
          LingoFlow AI
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-[#bec6e0]/60">
          {t("appSidebar.tagline")}
        </p>
      </div>
      <nav className="flex-1 space-y-2">
        {navItems.map((item) => {
          const isActive = isNavActive(pathname, item.href);
          const baseClass =
            "flex items-center gap-3 rounded-xl px-4 py-3 font-label text-sm transition-all duration-300";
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
              }}
              className={`${baseClass} ${
                isActive
                  ? "scale-[1.02] border-r-2 border-[#d2bbff] bg-[#bec6e0]/5 font-bold text-[#d2bbff]"
                  : "text-[#bec6e0]/60 hover:bg-[#bec6e0]/5 hover:text-[#bec6e0]"
              }`}
            >
              <Icon className={iconClass} aria-hidden />
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
