import { AppSidebar } from "@/components/app/AppSidebar";
import { AppTopBar } from "@/components/app/AppTopBar";
import { AppChromeProvider } from "@/components/providers/AppChromeProvider";
import { I18nProvider } from "@/components/providers/I18nProvider";
import { ProfileI18nBridge } from "@/components/providers/ProfileI18nBridge";
import { ProfileProvider } from "@/components/providers/ProfileProvider";
import { ProtectedPageRefreshProvider } from "@/components/providers/ProtectedPageRefreshProvider";
import { UI_LOCALE_COOKIE_NAME } from "@/lib/i18n/cache";
import { resolveUiLocale } from "@/lib/i18n/config";
import { cookies } from "next/headers";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const cookieRaw = cookieStore.get(UI_LOCALE_COOKIE_NAME)?.value;
  const initialLocale = resolveUiLocale(cookieRaw ?? null);

  return (
    <I18nProvider initialLocale={initialLocale}>
      <ProfileProvider>
        <ProfileI18nBridge />
        <ProtectedPageRefreshProvider>
          <AppChromeProvider>
            <div className="bg-background text-on-background min-h-screen">
              <AppSidebar />
              <AppTopBar />
              <main className="ml-64 min-h-screen px-10 pt-24 pb-12">{children}</main>
            </div>
          </AppChromeProvider>
        </ProtectedPageRefreshProvider>
      </ProfileProvider>
    </I18nProvider>
  );
}
