import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP } from "next/font/google";
import { LiffProvider } from "@/components/providers/liff-provider";
import "./globals.css";

const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "間取りプランナー | LINE LIFF 家づくり検討アプリ",
  description:
    "土地・前面道路・セットバック・1F/2F間取り・階段幅・車配置・日当たりをスマホ320pxから手軽にシミュレーションできるLINE LIFFアプリ",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className={`${notoSansJp.variable} h-full antialiased`}>
      <body className="min-h-full min-w-[320px] overflow-x-hidden flex flex-col">
        <LiffProvider>{children}</LiffProvider>
      </body>
    </html>
  );
}
