import { NavigationTopLoader } from "@/components/app/NavigationTopLoader";
import { ScrollToTopOnRoute } from "@/components/app/ScrollToTopOnRoute";
import { QueryProvider } from "@/components/providers/QueryProvider";
import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "LingoFlow AI",
  description:
    "AI-powered language learning for text you select in the browser, with a Chrome extension.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      className={`${inter.variable} ${plusJakarta.variable} dark scroll-smooth h-full antialiased`}
      suppressHydrationWarning
    >
      {/* suppressHydrationWarning: browser extensions may inject extra attributes on body/html */}
      <body
        className="select-none selection:bg-secondary/30 selection:text-secondary min-h-full flex flex-col"
        suppressHydrationWarning
      >
        <QueryProvider>
          <NavigationTopLoader />
          <ScrollToTopOnRoute />
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
