"use client";

import Link from "next/link";
import { CreditGauge, Loading, MiniProgress, SHIPPER_ID, StatusBadge, PageHead } from "@/components/ui";
import { creditLine, invoiceTotal, principal, ruleCheck } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, usdc, won } from "@/lib/labels";

// S1 화주 대시보드
export default function ShipperDashboard() {
  const { state, act, busy } = useLedger();
  if (!state) return <Loading />;
  const s = state.shippers[0];
  const c = creditLine(state, SHIPPER_ID);
  const mine = state.invoices.filter((i) => i.shipperId === SHIPPER_ID && i.status !== "REJECTED");
  const pending = mine.filter((i) => i.status === "PENDING_APPROVAL");
  const due = mine.filter((i) => i.status === "SETTLED" || i.status === "OVERDUE");

  return (
    <main className="page">
        <PageHead title="대시보드" />
        <div className="grid2">
          <div className="col">
            <CreditGauge state={state} />

            {(!s.rule || pending.length > 0 || due.length > 0) && (
              <div className="panel">
                <div className="ph">
                  <h4>처리할 일</h4>
                </div>
                {!s.rule && (
                  <Link className="item" href="/shipper/rules">
                    <span className="badge b-warn">설정 필요</span>
                    <div className="grow">자동승인 규칙이 없습니다. 모든 청구서를 직접 승인해야 합니다</div>
                    <span className="btn sm">설정</span>
                  </Link>
                )}
                {pending.map((inv) => {
                  const why = ruleCheck(state, s, inv.carrierId, inv.lines).reason;
                  return (
                    <div className="item" key={inv.id}>
                      <span className="badge b-warn">승인 요청</span>
                      <div className="grow">
                        <b className="mono">{inv.id}</b> · {won(invoiceTotal(inv))}원
                        <div className="muted small">
                          {inv.kind === "ADJ" ? `추가 청구 · ${inv.reason} · ` : ""}
                          {why || "규칙 기준 초과"}
                        </div>
                      </div>
                      <button className="btn sm ghost" disabled={busy} onClick={() => act({ type: "reject_invoice", invoiceId: inv.id })}>
                        거절
                      </button>
                      <button className="btn sm pri" disabled={busy} onClick={() => act({ type: "approve_invoice", invoiceId: inv.id })}>
                        승인
                      </button>
                    </div>
                  );
                })}
                {due.map((inv) => (
                  <Link className="item" href="/shipper/repay" key={inv.id}>
                    <span className={`badge ${inv.status === "OVERDUE" ? "b-crit" : "b-acc"}`}>
                      {inv.status === "OVERDUE" ? "연체" : "상환 예정"}
                    </span>
                    <div className="grow">
                      <b className="mono">{inv.id}</b> {inv.kind === "ADJ" && <span className="muted">(추가 청구)</span>} · {won(principal(inv))}원 · 만기 {kst(inv.dueAt, false)}
                    </div>
                    <span className="btn sm">상환</span>
                  </Link>
                ))}
              </div>
            )}

            <div className="panel">
              <div className="ph">
                <h4>진행 중 화물</h4>
              </div>
              {mine.some((i) => i.kind === "MAIN") ? (
                <table className="wt">
                  <thead>
                    <tr>
                      <th>B/L</th>
                      <th>본선 · 항차</th>
                      <th>입항 예정</th>
                      <th className="r">금액</th>
                      <th>상태</th>
                      <th>진행</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mine.filter((i) => i.kind === "MAIN").map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <Link className="btn sm ghost mono" href={`/shipper/shipments/${inv.bl}`}>
                            {inv.bl}
                          </Link>
                        </td>
                        <td>
                          {inv.vessel} {inv.voyage}
                        </td>
                        <td className="num">{kst(inv.eta)}</td>
                        <td className="r num">{won(invoiceTotal(inv))}</td>
                        <td>
                          <StatusBadge inv={inv} />
                        </td>
                        <td>
                          <MiniProgress inv={inv} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">
                  진행 중인 화물이 없습니다
                  <span className="small">입항 며칠 전 선사 청구서가 자동으로 들어오면 여기에 나타납니다</span>
                </div>
              )}
            </div>
          </div>

          <div className="col">
            <div className="panel">
              <div className="ph">
                <h4>담보 현황</h4>
              </div>
              <div className="stack">
                {s.attestations.map((a) => (
                  <div className="item" key={a.id}>
                    <div className="grow">
                      <b>{a.label}</b>
                      <div className="muted small">
                        {a.attester} 계좌 · 질권 설정됨 · 인정 {state.config.ltvBps.SECURITY / 100}%
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="num">{won(c.securityValue)}</div>
                      <span className="badge b-ok">담보 확인됨</span>
                    </div>
                  </div>
                ))}
                {s.stableLocked > 0 ? (
                  <div className="item">
                    <div className="grow">
                      <b>USDC {usdc(s.stableLocked)}</b>
                      <div className="muted small">프로그램 락업 · 환율 {won(state.config.usdcKrw)}원 · 인정 {state.config.ltvBps.STABLE / 100}%</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div className="num">{won(c.stableValue)}</div>
                      <span className="badge b-chain">락업됨</span>
                    </div>
                  </div>
                ) : (
                  <Link className="item" href="/shipper/collateral">
                    <div className="grow">
                      <b>USDC (로드맵)</b>
                      <div className="muted small">아직 없음 · 잠그면 한도가 늘어납니다</div>
                    </div>
                    <span className="btn sm">잠그기 →</span>
                  </Link>
                )}
              </div>
              <p className="muted small">담보는 각 기관이 보관합니다. 서비스는 담보를 들고 있지 않습니다.</p>
            </div>
          </div>
        </div>
      </main>
  );
}
