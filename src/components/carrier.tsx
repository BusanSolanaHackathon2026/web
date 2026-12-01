"use client";

import { useState } from "react";
import { LinesTable, StatusBadge } from "@/components/ui";
import { invoiceTotal, storageDays, suggestedFinalLines } from "@/lib/domain/engine";
import type { Carrier, Invoice } from "@/lib/domain/types";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

export const CARRIER_ID = "haeun";

// 최종 금액 확정: 반출 순간 시스템이 보관료를 계산해 두고, 선사는 확인만 한다.
// 추가 작업비가 있을 때만 선사가 금액을 넣는다.
export function FinalizeCard({ inv }: { inv: Invoice }) {
  const { state, act, busy } = useLedger();
  const [extraOn, setExtraOn] = useState(false);
  const [other, setOther] = useState(0);
  const [memo, setMemo] = useState("");
  const sd = storageDays(state!, inv);
  const auto = suggestedFinalLines(state!, inv);
  const extra = [...auto, ...(extraOn && other > 0 ? [{ code: "ETC", desc: memo.trim() || "추가 작업비", amount: other }] : [])];
  const paid = invoiceTotal(inv);
  const add = extra.reduce((a, x) => a + x.amount, 0);
  return (
    <div className="panel hero">
      <div className="ph">
        <h4>최종 금액 확인</h4>
        <span className="badge b-info">시스템 계산 완료</span>
      </div>
      <dl className="kv">
        <dt>예상 청구 (입항 때 받음)</dt>
        <dd className="num">{won(paid)}</dd>
        <dt>보관</dt>
        <dd>
          입항 {kst(inv.arrivedAt, false)} → 반출 {kst(inv.releasedAt, false)} = {sd.elapsed}일, 무료 {sd.free}일 →{" "}
          <b>유료 {sd.charged}일</b>
        </dd>
        <dt>남은 예약</dt>
        <dd className="num">{won(inv.reserved)}</dd>
      </dl>
      {extra.length ? <LinesTable lines={extra} /> : <p className="muted small">무료 보관 기간 안에 반출되어 추가 비용이 없습니다.</p>}
      <label className="chk small">
        <input type="checkbox" checked={extraOn} onChange={(e) => setExtraOn(e.target.checked)} />
        추가 작업비가 있음 (검사 이동, CFS 작업 등)
      </label>
      {extraOn && (
        <div className="grid2e">
          <div className="field">
            <label htmlFor="memo">내용</label>
            <div className="inp">
              <input id="memo" placeholder="예: 세관 검사 이동" value={memo} onChange={(e) => setMemo(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="etc">금액</label>
            <div className="inp">
              <input id="etc" className="num" inputMode="numeric" value={won(other)} onChange={(e) => setOther(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)} />
              <span className="muted">원</span>
            </div>
          </div>
        </div>
      )}
      <div className="sum">
        <span>최종 금액</span>
        <span className="mid">{won(paid + add)}원</span>
      </div>
      <button className="btn pri block" disabled={busy} onClick={() => act({ type: "finalize_invoice", invoiceId: inv.id, extraLines: extra })}>
        확인하고 확정
      </button>
      <p className="muted small">추가 비용은 남은 예약에서 바로 지급되고, 쓰지 않은 예약은 화주 한도로 돌아갑니다.</p>
    </div>
  );
}

// 추가 청구 목록 (선사·화주 공통)
export function AdjustmentList({ list, canApprove }: { list: Invoice[]; canApprove?: boolean }) {
  const { act, busy } = useLedger();
  if (!list.length) return null;
  return (
    <div className="panel">
      <div className="ph">
        <h4>추가 청구</h4>
        <span className="badge b-gray">{list.length}건</span>
      </div>
      <table className="wt">
        <tbody>
          {list.map((a) => (
            <tr key={a.id}>
              <td>
                <div className="mono">{a.id}</div>
                <div className="muted small">
                  {kst(a.issuedAt)} · {a.reason}
                </div>
              </td>
              <td>{a.lines.map((l) => l.desc).join(", ")}</td>
              <td className="r num">{won(invoiceTotal(a))}</td>
              <td className="r">
                {canApprove && a.status === "PENDING_APPROVAL" ? (
                  <span className="row" style={{ justifyContent: "flex-end", gap: 6 }}>
                    <button className="btn sm ghost" disabled={busy} onClick={() => act({ type: "reject_invoice", invoiceId: a.id })}>
                      거절
                    </button>
                    <button className="btn sm pri" disabled={busy} onClick={() => act({ type: "approve_invoice", invoiceId: a.id })}>
                      승인
                    </button>
                  </span>
                ) : (
                  <StatusBadge inv={a} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 청구서 값마다 어디서 왔는지
export function SourcePanel({ inv, carrier }: { inv: Invoice; carrier: Carrier }) {
  const rows: [string, string, string][] = [
    ["B/L · 수하인 · 컨테이너", "적하목록", "선사 시스템 연동"],
    ["화주 매칭", "적하목록 수하인", "사업자번호 일치"],
    ["예상 청구 금액", "요율표", `컨테이너 ${inv.containers.length}대 × 선사 기본 요율`],
    ["입항 예정", "선사 스케줄", kst(inv.eta)],
    ["실제 입항", "입항 오라클", inv.arrivedAt ? `PORT-MIS · ${kst(inv.arrivedAt)}` : "대기"],
    ["반출", "게이트", inv.releasedAt ? `D/O 반출 처리 · ${kst(inv.releasedAt)}` : "대기"],
    ["보관료", "요율표 × 보관일", `무료 ${carrier.freeDays}일 초과분 × ${won(carrier.tariff.stgPerDay)}원`],
  ];
  return (
    <div className="panel">
      <div className="ph">
        <h4>데이터 출처</h4>
        <span className="sub">사람이 입력한 값 없음</span>
      </div>
      <table className="wt">
        <tbody>
          {rows.map(([k, src, d]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>
                <span className="badge b-gray">{src}</span>
              </td>
              <td className="muted small">{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaidSummary({ inv, feeBps }: { inv: Invoice; feeBps: number }) {
  if (!inv.draws.length) return null;
  const gross = inv.draws.reduce((a, d) => a + d.amount, 0);
  return (
    <div className="panel okp">
      <div className="ph">
        <h4>수금 내역</h4>
        <span className="badge b-ok">미수금 0</span>
      </div>
      <table className="wt">
        <tbody>
          {inv.draws.map((d, i) => (
            <tr key={i}>
              <td className="num">{kst(d.at)}</td>
              <td>{i === 0 ? "입항 지급" : "추가 비용 지급"}</td>
              <td className="r num">{won(d.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row between small">
        <span className="muted">거래 수수료 ({feeBps / 100}%)</span>
        <span className="num">−{won(inv.feeTotal)}</span>
      </div>
      <div className="sum">
        <span>받은 금액</span>
        <span className="num">{won(gross - inv.feeTotal)}원</span>
      </div>
    </div>
  );
}

export { LinesTable };
