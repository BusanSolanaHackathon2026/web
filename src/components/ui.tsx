"use client";

import Link from "next/link";
import { creditLine } from "@/lib/domain/engine";
import type { Invoice, LedgerState } from "@/lib/domain/types";
import { STABLE, STATUS, kst, won } from "@/lib/labels";

export const SHIPPER_ID = "hanbit";

export function Loading() {
  return <div className="empty">원장 상태를 불러오는 중…</div>;
}

// 원화 스테이블코인 토큰 표시. 티커가 아직 없어서 티커 대신 토큰 아이콘·체인·페그로 "코인"임을 보여 준다.
export function StableToken() {
  return (
    <span className="token">
      <span className="token-ico" aria-hidden>
        ₩
      </span>
      <span>
        <b>{STABLE}</b>
        <small>Solana SPL 토큰 · 1개 = 1원 · 발행사 미정</small>
      </span>
    </span>
  );
}

export function PageHead({ title, desc, children }: { title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatusBadge({ inv }: { inv: Invoice }) {
  const [label, cls] = STATUS[inv.status];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function CreditGauge({ state }: { state: LedgerState }) {
  const c = creditLine(state, SHIPPER_ID);
  const pct = (v: number) => `${c.limit ? (v / c.limit) * 100 : 0}%`;
  return (
    <div className="panel hero">
      <div className="ph">
        <h4>가용 한도</h4>
        <Link className="btn sm ghost" href="/shipper/collateral">
          한도 보기
        </Link>
      </div>
      <div className="row" style={{ alignItems: "baseline", gap: 8 }}>
        <span className="big">{won(c.available)}</span>
        <span className="muted">원 / 전체 {won(c.limit)}원</span>
      </div>
      <div className="bar">
        <span style={{ width: pct(c.outstanding), background: "var(--brand)" }} />
        <span style={{ width: pct(c.reserved), background: "var(--info)" }} />
      </div>
      <div className="legend">
        <span><b style={{ background: "var(--brand)" }} />사용 {won(c.outstanding)}</span>
        <span><b style={{ background: "var(--info)" }} />예약 {won(c.reserved)}</span>
        <span><b style={{ background: "var(--fill2)" }} />가용 {won(c.available)}</span>
      </div>
      {c.overdue && <div className="callout crit">연체 중인 건이 있어 새 청구서 자동 승인이 멈췄습니다.</div>}
    </div>
  );
}

// 진행 단계 표시 (대시보드 표의 작은 막대)
export function MiniProgress({ inv }: { inv: Invoice }) {
  const steps = [
    true,
    inv.status !== "PENDING_APPROVAL" && inv.status !== "REJECTED",
    !!inv.arrivedAt,
    !!inv.arrivedAt,
    !!inv.releasedAt,
    !!inv.settledAt,
    !!inv.repaidAt,
  ];
  return (
    <span style={{ display: "flex", gap: 3 }} aria-label="진행 단계">
      {steps.map((x, i) => (
        <i
          key={i}
          style={{
            display: "block",
            width: 14,
            height: 5,
            borderRadius: 2,
            background: x ? (i === 2 || i === 3 ? "var(--accent)" : "var(--brand)") : "var(--fill2)",
          }}
        />
      ))}
    </span>
  );
}

export function Timeline({ inv }: { inv: Invoice }) {
  const approved = inv.status !== "PENDING_APPROVAL" && inv.status !== "REJECTED";
  const st: [string, boolean, string][] = [
    ["청구 접수", true, kst(inv.issuedAt)],
    [inv.autoApproved ? "자동 승인·예약" : "승인·예약", approved, kst(inv.issuedAt)],
    ["입항", !!inv.arrivedAt, kst(inv.arrivedAt)],
    ["지급 + D/O", !!inv.arrivedAt, kst(inv.arrivedAt)],
    ["반출", !!inv.releasedAt, kst(inv.releasedAt)],
    ["금액 확정", !!inv.settledAt, kst(inv.settledAt)],
    ["상환", !!inv.repaidAt, kst(inv.repaidAt)],
  ];
  return (
    <div className="tlw">
      <div className={`tl-br ${inv.arrivedAt ? "on" : ""}`}>
        <span>{inv.arrivedAt ? "한 번에 처리 · 1 tx" : "입항하면 한 번에"}</span>
      </div>
      {st.map(([label, done, at], i) => {
        const cls = done ? (i === 2 || i === 3 ? "hot" : "done") : "";
        const sub = done ? at : i === 6 && inv.dueAt ? `만기 ${kst(inv.dueAt, false)}` : "대기";
        return (
          <div key={label} className={`tl-st ${cls}`}>
            <span className="tl-dot">{i + 1}</span>
            <b>{label}</b>
            <small>{sub}</small>
          </div>
        );
      })}
    </div>
  );
}

export function LinesTable({ lines, extra }: { lines: Invoice["lines"]; extra?: Invoice["lines"] }) {
  return (
    <table className="wt">
      <tbody>
        {[...lines, ...(extra ?? [])].map((l, i) => (
          <tr key={i}>
            <td className="mono">{l.code}</td>
            <td>{l.desc}</td>
            <td className="r num">{won(l.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
