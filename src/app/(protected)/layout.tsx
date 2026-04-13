import { AppSidebar } from "@/components/app/AppSidebar";
import { AppTopBar } from "@/components/app/AppTopBar";
import { I18nProvider } from "@/components/providers/I18nProvider";
import { ProfileI18nBridge } from "@/components/providers/ProfileI18nBridge";
import { ProfileProvider } from "@/components/providers/ProfileProvider";

export default function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ProfileProvider>
      <I18nProvider>
        <ProfileI18nBridge />
        <div className="bg-background text-on-background min-h-screen">
          <AppSidebar />
          <AppTopBar />
          <main className="ml-64 min-h-screen px-10 pt-24 pb-12">{children}</main>
        </div>
      </I18nProvider>
    </ProfileProvider>
  );
}
