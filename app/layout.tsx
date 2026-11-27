import type { Metadata, Viewport } from "next";
import "./globals.css";
import { GameProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: {
    default: "تحديات بدر | Bader Challenges",
    template: "%s | تحديات بدر",
  },
  description:
    "منصة ألعاب وتحديات تفاعلية متصلة ببث TikTok LIVE: تسجيل المشاهدين من التعليقات، عجلة حظ بالأسماء والصور، وأكثر من 390 سؤال وتحدي.",
  applicationName: "تحديات بدر | Bader Challenges",
  keywords: ["تحديات", "بدر", "عجلة الحظ", "لعبة جماعية", "أسئلة", "تحديات بدر"],
  authors: [{ name: "Bader Challenges" }],
  openGraph: {
    title: "تحديات بدر | Bader Challenges",
    description: "عجلة حظ، أسئلة وتحديات، وتجربة لعب لا تُنسى مع أصحابك.",
    type: "website",
    locale: "ar_SA",
    siteName: "تحديات بدر",
  },
  icons: {
    icon: [{ url: "/logo.webp", type: "image/webp" }],
    apple: [{ url: "/logo.webp" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#05030a",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@400;700&family=Reem+Kufi:wght@600;700&family=El+Messiri:wght@400;500;600;700&family=Cairo:wght@400;600;700;800;900&family=Rajdhani:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        <GameProvider>
          <AppShell>{children}</AppShell>
        </GameProvider>
      </body>
    </html>
  );
}
