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

const PROFILE_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuClO8-SVI50kPy7IE88GiMOvSHz2-48oAumE-TGhdbymUquean0mVPg0tp_LO2ngvGFwJbHTSDA6e4KI0iraU58OakaUc7UnO-7-yEu01iq5fH-jjEliyL405AktauJpZyfkYVCP1xeO3vK8bprFexTig3emQeeQoOq7UNrVNX9j2WPUjBLIurNnI2Okgd9j6uAX-zOzziOsoIrnGcc_mCx6HD7rHTBREqWEjY-W7zPXgJx5x_-mJcbfUm2cHt9GJsvNYQEHaPXAfTk";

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
      <div className="mt-auto">
        <button
          type="button"
          className="text-on-primary w-full rounded-xl bg-gradient-to-br from-primary to-primary-container py-4 text-sm font-bold shadow-lg shadow-primary/10 transition-transform active:scale-95"
        >
          Start Flow Session
        </button>
        <div className="mt-6 flex items-center gap-3 px-2">
          <div className="border-secondary/20 bg-surface-container-high h-10 w-10 overflow-hidden rounded-full border-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="User Profile"
              className="h-full w-full object-cover"
              src={PROFILE_IMG}
            />
          </div>
          <div>
            <p className="text-on-surface text-sm font-bold">Alex Rivera</p>
            <p className="text-on-surface-variant text-xs">Pro Learner</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
