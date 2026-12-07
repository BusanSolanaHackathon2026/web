import type { Metadata } from "next";
import localFont from "next/font/local";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "@/components/Toaster";
import { DemoGuide } from "@/components/DemoGuide";
import { LedgerProvider } from "@/lib/client/ledger";
import "./globals.css";

const sans = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-sans",
  weight: "45 920",
  display: "swap",
});
// 로고·큰 숫자용 (발표 덱과 같은 Space Grotesk)
const display = Space_Grotesk({
  weight: ["500", "700"],
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});
const mono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "D&D Pass · 입항하는 순간, 바로 반출",
  description: "담보 기반 신용한도로 입항 순간 부대비용 지급과 D/O 발급을 자동으로 처리합니다",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={`${sans.variable} ${mono.variable} ${display.variable}`}>
      <body>
        {/* 업무 화면은 경로·실시간 상태에 의존하므로 요청 시점에 그린다 */}
        <Suspense fallback={null}>
          <LedgerProvider>
            {children}
            <Toaster />
            <DemoGuide />
          </LedgerProvider>
        </Suspense>
      </body>
    </html>
  );
}
