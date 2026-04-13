import { Bell, Search } from "lucide-react";

const AVATAR_IMG =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuASElSsmBdlUJHhI8_BLHdgNGJ0D_ZjcA3jhi5v6fD7CkWyQHHVVj_XB-Ty1PNKU3bU_4Zc7wdaKSB6x_SJh68KbgDncJ14MwzPNmRaT7NCElczFX6QVlod7wT4HjYIMEGeZ4P-ISHYR-bftZ_DYq8rZVTIzP2gAwKysSzp9wzGLy_tYtmbj-zWdfKyfk8zxuTdce9X77bCTVc00p8J2tUiQvdX22K14D-VwWYbvWbfIQtX5Kh_LhoJ4rz29sXI1WZWjosdadxunClg";

export function AppTopBar() {
  return (
    <header className="fixed right-0 top-0 left-64 z-40 flex h-20 items-center justify-between bg-[#0b1326]/80 px-10 backdrop-blur-xl">
      <div className="flex flex-1 items-center gap-4">
        <div className="group relative w-full max-w-md">
          <Search
            className="text-[#bec6e0]/40 group-focus-within:text-tertiary pointer-events-none absolute top-1/2 left-3 h-[22px] w-[22px] -translate-y-1/2 transition-colors"
            aria-hidden
            strokeWidth={2}
          />
          <input
            type="search"
            placeholder="Search insights or vocabulary..."
            className="focus:ring-tertiary/50 w-full rounded-full border-none bg-surface-container-high py-2.5 pr-4 pl-11 text-sm text-on-surface placeholder:text-[#bec6e0]/40 transition-all focus:ring-2"
            aria-label="Search insights or vocabulary"
          />
        </div>
      </div>
      <div className="flex items-center gap-6">
        <button
          type="button"
          className="relative p-2 text-[#bec6e0]/40 transition-colors hover:text-[#4ae176]"
          aria-label="Notifications"
        >
          <Bell className="h-[22px] w-[22px]" aria-hidden strokeWidth={2} />
          <span className="bg-tertiary absolute top-2 right-2 h-2 w-2 rounded-full" />
        </button>
        <div className="border-outline-variant/20 flex items-center gap-3 border-l pl-6">
          <span className="text-sm font-medium text-[#bec6e0]">Alex Rivera</span>
          <div className="bg-surface-container-highest h-8 w-8 overflow-hidden rounded-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Alex Rivera"
              className="h-full w-full object-cover"
              src={AVATAR_IMG}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
