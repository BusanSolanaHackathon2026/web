"use client";

import { useState } from "react";
import { Loading, PageHead } from "@/components/ui";
import { CHARGE_ITEMS, DEFAULT_RULE } from "@/lib/domain/seed";
import type { AutoRule } from "@/lib/domain/types";
import { useLedger } from "@/lib/client/ledger";
import { won } from "@/lib/labels";


// S3 자동승인 규칙
export default function RulesPage() {
  const { state } = useLedger();
  if (!state) return <Loading />;
  // 저장된 규칙이 바뀌면 폼을 새로 띄운다
  return <RulesForm key={state.shippers[0].rule ? JSON.stringify(state.shippers[0].rule) : "none"} />;
}

function RulesForm() {
  const { state, act, busy } = useLedger();
  const saved = state!.shippers[0].rule;
  const [rule, setRule] = useState<AutoRule>(saved ?? DEFAULT_RULE);
  const s = state!;
  const toggle = <K extends "carriers" | "items">(k: K, v: string) =>
    setRule((r) => ({ ...r, [k]: r[k].includes(v) ? r[k].filter((x) => x !== v) : [...r[k], v] }));
  const dirty = JSON.stringify(rule) !== JSON.stringify(saved);

  // 규칙 미리보기 (자동 승인 여부만, 한도는 보지 않음)
  const sample = [
    { label: "해운라인 · THC 외", carrier: "haeun", codes: ["THC", "DOC", "WHF", "CCF"], amount: 506_000 },
    { label: "해운라인 · 6×40ft", carrier: "haeun", codes: ["THC"], amount: 3_420_000 },
    { label: "미등록 선사", carrier: "other", codes: ["THC"], amount: 188_000 },
  ].map((x) => ({
    ...x,
    ok: rule.carriers.includes(x.carrier) && x.codes.every((c) => rule.items.includes(c)) && x.amount <= rule.perInvoiceCap,
  }));

  return (
    <main className="page">
        <PageHead title="자동승인 규칙" desc="이 기준을 통과한 청구서는 사람이 확인하지 않고 바로 승인되고, 입항하면 자동으로 지급됩니다." />
        <div className="grid2">
          <div className="col">
            <div className="panel">
              <div className="ph">
                <h4>거래 선사</h4>
                <span className="sub">등록한 선사의 청구서만 자동 승인</span>
              </div>
              <div className="row">
                {s.carriers.map((c) => (
                  <label key={c.id} className="chk chip">
                    <input type="checkbox" checked={rule.carriers.includes(c.id)} onChange={() => toggle("carriers", c.id)} />
                    {c.name}
                  </label>
                ))}
                <span className="muted small">선사 지갑 주소로 식별해 사칭 청구를 막습니다</span>
              </div>
            </div>
            <div className="panel">
              <div className="ph">
                <h4>허용 항목</h4>
              </div>
              <div className="row" style={{ gap: 16 }}>
                {CHARGE_ITEMS.map((it) => (
                  <label key={it.code} className="chk">
                    <input type="checkbox" checked={rule.items.includes(it.code)} onChange={() => toggle("items", it.code)} />
                    <span className="mono">{it.code}</span> {it.desc}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid2e">
              <div className="panel">
                <h4>금액</h4>
                <div className="field">
                  <label htmlFor="cap">건당 상한</label>
                  <div className="inp">
                    <input id="cap" className="num" inputMode="numeric" value={won(rule.perInvoiceCap)} onChange={(e) => setRule({ ...rule, perInvoiceCap: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })} />
                    <span className="muted">원</span>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="buf">예약 여유분 (보관료 대비)</label>
                  <div className="inp">
                    <input id="buf" className="num" inputMode="numeric" value={rule.bufferBps / 100} onChange={(e) => setRule({ ...rule, bufferBps: Math.max(100, Number(e.target.value.replace(/[^0-9]/g, "")) || 0) * 100 })} />
                    <span className="muted">%</span>
                  </div>
                </div>
              </div>
              <div className="panel">
                <h4>기준을 넘으면</h4>
                <label className="chk">
                  <input type="radio" name="ov" checked={rule.overflow === "REQUEST"} onChange={() => setRule({ ...rule, overflow: "REQUEST" })} />
                  결재권자에게 승인 요청
                </label>
                <label className="chk">
                  <input type="radio" name="ov" checked={rule.overflow === "REJECT"} onChange={() => setRule({ ...rule, overflow: "REJECT" })} />
                  자동으로 거절
                </label>
              </div>
            </div>
          </div>
          <div className="col">
            <div className="panel hero">
              <div className="ph">
                <h4>이 규칙을 적용하면</h4>
              </div>
              <table className="wt">
                <tbody>
                  {sample.map((x) => (
                    <tr key={x.label}>
                      <td>{x.label}</td>
                      <td className="r num">{won(x.amount)}</td>
                      <td>
                        {x.ok ? (
                          <span className="badge b-ok">자동 승인</span>
                        ) : rule.overflow === "REQUEST" ? (
                          <span className="badge b-warn">승인 요청</span>
                        ) : (
                          <span className="badge b-crit">자동 거절</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {saved && !dirty ? (
              <div className="panel okp">
                <h4>규칙 저장됨</h4>
                <p className="small">다음 청구서부터 적용됩니다.</p>
              </div>
            ) : (
              <button className="btn pri lg block" disabled={busy} onClick={() => act({ type: "set_auto_rule", rule })}>
                {saved ? "변경 저장" : "규칙 저장"}
              </button>
            )}
          </div>
        </div>
      </main>
  );
}
