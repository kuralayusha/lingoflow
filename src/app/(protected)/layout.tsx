import { AppSidebar } from "@/components/app/AppSidebar";
import { AppTopBar } from "@/components/app/AppTopBar";

export default function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="bg-background text-on-background min-h-screen">
      <AppSidebar />
      <AppTopBar />
      <main className="ml-64 min-h-screen px-10 pt-24 pb-12">{children}</main>
    </div>
  );
}
