"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLedger } from "@/lib/client/ledger";
import type { LedgerState } from "@/lib/domain/types";
import { SERVICE } from "@/lib/labels";

type RoleKey = "shipper" | "carrier" | "gate" | "demo";

interface MenuItem {
  href: string;
  label: string;
  dot?: (s: LedgerState) => boolean;
  exact?: boolean;
}

// 실서비스에서는 로그인한 지갑이 곧 조직이다 (D-6). 지금은 역할별 고정 조직.
const ROLES: Record<RoleKey, { label: string; cls: string; org: string; wallet: string; menu: MenuItem[] }> = {
  shipper: {
    label: "화주",
    cls: "r-shipper",
    org: "(주)한빛정밀",
    wallet: "7xKp…3fQa",
    menu: [
      { href: "/shipper", label: "대시보드", exact: true, dot: (s) => s.invoices.some((i) => i.status === "PENDING_APPROVAL") },
      { href: "/shipper/shipments", label: "화물" },
      { href: "/shipper/collateral", label: "담보" },
      { href: "/shipper/rules", label: "자동승인 규칙" },
      { href: "/shipper/repay", label: "상환", dot: (s) => s.invoices.some((i) => i.status === "SETTLED" || i.status === "OVERDUE") },
    ],
  },
  carrier: {
    label: "선사",
    cls: "r-carrier",
    org: "해운라인",
    wallet: "Hn4e…L9wd",
    menu: [
      {
        href: "/carrier",
        label: "대시보드",
        exact: true,
        dot: (s) =>
          s.invoices.some(
            (i) =>
              i.carrierId === "haeun" &&
              (i.status === "RELEASED" || (!!i.lateReturnDays && !s.invoices.some((a) => a.parentId === i.id && a.lines.some((l) => l.code === "DET")))),
          ),
      },
      { href: "/carrier/arrivals", label: "입항 예정 B/L" },
      { href: "/carrier/invoices", label: "청구서" },
      { href: "/carrier/shippers", label: "거래 화주" },
      { href: "/carrier/settings", label: "설정" },
    ],
  },
  gate: {
    label: "터미널 게이트",
    cls: "r-gate",
    org: "신항 3부두 게이트",
    wallet: "Gt8m…2xVb",
    menu: [
      { href: "/gate", label: "D/O 확인", exact: true },
      { href: "/gate/history", label: "반출 기록" },
    ],
  },
  demo: {
    label: "데모 컨트롤",
    cls: "r-oracle",
    org: "팀 관리자 키 (데모 한정)",
    wallet: "Adm1…n0de",
    menu: [{ href: "/demo", label: "외부 시스템 시뮬레이터", exact: true }],
  },
};

export function AppShell({ role, children }: { role: RoleKey; children: React.ReactNode }) {
  const path = usePathname();
  const { state } = useLedger();
  const r = ROLES[role];
  return (
    <div className={`shell ${r.cls}`}>
      <header className="appbar">
        <Link href="/" className="logo">
          <s />
          {SERVICE}
        </Link>
        <span className={`who ${r.cls}`}>{r.label}</span>
        <nav className="menu" aria-label={`${r.label} 메뉴`}>
          {r.menu.map((m) => {
            const on = m.exact ? path === m.href : path.startsWith(m.href);
            return (
              <Link key={m.href} href={m.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
                {m.label}
                {state && m.dot?.(state) && <span className="b" aria-label="확인할 항목 있음" />}
              </Link>
            );
          })}
        </nav>
        <div className="right">
          <span className="org">
            <span className="av" aria-hidden>
              {r.org.replace("(주)", "").slice(0, 1)}
            </span>
            <span className="orgname">{r.org}</span>
          </span>
          <span className="wallet" title="연결된 지갑">
            {r.wallet}
          </span>
          <Link href="/" className="btn sm ghost">
            로그아웃
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}
