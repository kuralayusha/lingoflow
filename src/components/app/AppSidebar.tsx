"use client";

import {
  Brain,
  LayoutDashboard,
  Library,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems: (
  | {
      href:
        | "/dashboard"
        | "/library"
        | "/training"
        | "/community"
        | "/settings";
      label: string;
      Icon: LucideIcon;
    }
  | { label: string; Icon: LucideIcon }
)[] = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/library", label: "My Library", Icon: Library },
  { href: "/training", label: "Training", Icon: Brain },
  { href: "/community", label: "Community", Icon: Users },
  { href: "/settings", label: "Settings", Icon: Settings },
];

const iconClass = "h-[22px] w-[22px] shrink-0";

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed left-0 top-0 z-50 flex h-full w-64 flex-col bg-[#0b1326] px-6 py-8 shadow-[0_0_64px_rgba(210,187,255,0.06)] dark:bg-[#0b1326]">
      <div className="mb-10">
        <h1 className="font-headline text-2xl font-black tracking-tighter text-[#bec6e0]">
          LingoFlow AI
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-[#bec6e0]/60">
          The Cognitive Flow
        </p>
      </div>
      <nav className="flex-1 space-y-2">
        {navItems.map((item) => {
          const isActive = "href" in item && item.href === pathname;
          const baseClass =
            "flex items-center gap-3 rounded-xl px-4 py-3 font-label text-sm transition-all duration-300";
          const Icon = item.Icon;
          if ("href" in item) {
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`${baseClass} ${
                  isActive
                    ? "scale-[1.02] border-r-2 border-[#d2bbff] bg-[#bec6e0]/5 font-bold text-[#d2bbff]"
                    : "text-[#bec6e0]/60 hover:bg-[#bec6e0]/5 hover:text-[#bec6e0]"
                }`}
              >
                <Icon className={iconClass} aria-hidden />
                <span>{item.label}</span>
              </Link>
            );
          }
          return (
            <span
              key={item.label}
              className={`${baseClass} cursor-not-allowed text-[#bec6e0]/40 opacity-70`}
              aria-disabled="true"
            >
              <Icon className={iconClass} aria-hidden />
              <span>{item.label}</span>
            </span>
          );
        })}
      </nav>
    </aside>
  );
}
