import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="bg-background text-on-background flex min-h-dvh flex-col overflow-x-hidden">
      <LandingHeader />
      <main className="relative flex w-full min-h-0 flex-1 flex-col items-center justify-center px-4 pt-[4.75rem] pb-2 md:px-6 md:pt-20 md:pb-3">
        {children}
      </main>
      <LandingFooter className="shrink-0 py-6 md:py-8" />
    </div>
  );
}
