import type { Metadata, Viewport } from "next";
import { LineMiniAppProvider } from "@/components/providers/line-mini-app-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "間取りプランナー | LINE ミニアプリ 家づくり検討ツール",
  description:
    "土地・前面道路・セットバック・1F/2F間取り・階段幅・車配置・窓連動日当たりをスマホ320pxから手軽にシミュレーションできる未認証LINEミニアプリ（Webプレビュー対応）",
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
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full min-w-[320px] overflow-x-hidden flex flex-col">
        <LineMiniAppProvider>{children}</LineMiniAppProvider>
      </body>
    </html>
  );
}
