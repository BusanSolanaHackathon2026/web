"use client";

import Link from "next/link";
import { Loading, SHIPPER_ID, PageHead } from "@/components/ui";
import { creditLine, interestAt, principal } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { LENDER, kst, won } from "@/lib/labels";

const KST = 9 * 3_600_000;
const DAY = 86_400_000;
const dday = (now: string, due: string) =>
  Math.floor((Date.parse(due) + KST) / DAY) - Math.floor((Date.parse(now) + KST) / DAY);

// S7 상환·연체
export default function RepayPage() {
  const { state, act, busy } = useLedger();
  if (!state) return <Loading />;
  const s = state.shippers[0];
  const c = creditLine(state, SHIPPER_ID);
  const mine = state.invoices.filter((i) => i.shipperId === SHIPPER_ID);
  const due = mine.filter((i) => i.status === "SETTLED" || i.status === "OVERDUE");
  const done = mine.filter((i) => i.status === "REPAID");
  const apr = state.config.aprBps / 100;

  return (
    <main className="page">
        <PageHead title="상환" desc="만기 전에 원금과 이자를 갚으면 한도가 바로 돌아옵니다." />
        {due.length === 0 && (
          <div className="empty">
            <b>갚을 금액이 없습니다</b>
            <span>금액이 확정되면 여기에 만기와 함께 나타납니다</span>
          </div>
        )}
        {due.map((inv) => {
          const p = principal(inv);
          const it = interestAt(state, inv);
          const d = dday(state.now, inv.dueAt!);
          const days = inv.draws.length ? Math.max(0, -dday(state.now, inv.draws[0].at)) : 0;
          const overdue = inv.status === "OVERDUE";
          return (
            <div className="grid2" key={inv.id}>
              <div className={`panel ${overdue ? "critp" : ""}`}>
                <div className="ph">
                  <h4>갚을 금액</h4>
                  {overdue && <span className="badge b-crit">연체 · 유예 {state.config.graceDays}일</span>}
                </div>
                <table className="wt">
                  <thead>
                    <tr>
                      <th>B/L</th>
                      <th className="r">원금</th>
                      <th className="r">경과</th>
                      <th className="r">이자 (연 {apr}%)</th>
                      <th>만기</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <div className="mono">{inv.id}</div>
                        {inv.kind === "ADJ" && <div className="muted small">추가 청구 · {inv.reason}</div>}
                      </td>
                      <td className="r num">{won(p)}</td>
                      <td className="r num">{days}일</td>
                      <td className="r num">{won(it)}</td>
                      <td className="num">
                        {kst(inv.dueAt, false)}{" "}
                        <span className={`badge ${d < 0 ? "b-crit" : "b-acc"}`}>{d < 0 ? `D+${-d}` : `D-${d}`}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="muted small">
                  이자는 실제로 돈이 나간 날부터 상환일까지 지급 건별로 일할 계산합니다. 예약만 된 동안에는 이자가 없습니다.
                </p>
                {overdue && (
                  <p className="small">
                    연체 중에는 새 청구서 자동 승인이 멈춥니다. 유예 기간이 지나면 {LENDER}이 담보를 회수합니다.
                  </p>
                )}
              </div>
              <div className="panel hero">
                <h4>상환 요약</h4>
                <div className="stack">
                  <div className="row between">
                    <span className="muted">원금</span>
                    <span className="num">{won(p)}</span>
                  </div>
                  <div className="row between">
                    <span className="muted">이자 · {LENDER} 몫</span>
                    <span className="num">{won(it)}</span>
                  </div>
                  <div className="sum">
                    <span>합계</span>
                    <span className="mid">{won(p + it)}원</span>
                  </div>
                  <div className="row between small">
                    <span className="muted">상환 후 가용 한도</span>
                    <span className="num">
                      {won(c.available)} → {won(c.available + p)}
                    </span>
                  </div>
                  <div className="row between small">
                    <span className="muted">지갑 원화 토큰</span>
                    <span className="num">{won(s.walletKrw)}</span>
                  </div>
                </div>
                <button className="btn pri lg block" disabled={busy} onClick={() => act({ type: "repay", invoiceId: inv.id })}>
                  {won(p + it)}원 상환하기
                </button>
              </div>
            </div>
          );
        })}
        {done.length > 0 && (
          <div className="panel">
            <div className="ph">
              <h4>상환 완료</h4>
            </div>
            <table className="wt">
              <thead>
                <tr>
                  <th>B/L</th>
                  <th className="r">원금</th>
                  <th className="r">이자</th>
                  <th className="r">합계</th>
                  <th>상환일</th>
                </tr>
              </thead>
              <tbody>
                {done.map((inv) => (
                  <tr key={inv.id}>
                    <td className="mono">{inv.id}</td>
                    <td className="r num">{won(inv.repaidAmount - inv.interestPaid)}</td>
                    <td className="r num">{won(inv.interestPaid)}</td>
                    <td className="r num">{won(inv.repaidAmount)}</td>
                    <td className="num">{kst(inv.repaidAt, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small">
              담보는 그대로 잠겨 있고 한도는 다시 {won(c.available)}원입니다. 다음 수입 건은 청구 단계부터 바로 시작합니다.{" "}
              <Link href="/shipper" className="mono" style={{ textDecoration: "underline" }}>
                대시보드
              </Link>
            </p>
          </div>
        )}
      </main>
  );
}
