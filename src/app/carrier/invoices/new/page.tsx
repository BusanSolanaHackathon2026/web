"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead } from "@/components/ui";
import { detentionLine, invoiceTotal, matchShipper, ruleCheck, sum, tariffLines } from "@/lib/domain/engine";
import { CHARGE_ITEMS } from "@/lib/domain/seed";
import type { ChargeLine, LedgerState } from "@/lib/domain/types";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

type Kind = "adj" | "main";

const ITEMS = [...CHARGE_ITEMS.filter((i) => i.code !== "DET"), { code: "DET", desc: "컨테이너 반납 지연료" }, { code: "ETC", desc: "추가 작업비" }];

// 청구서 작성: 수동으로 만드는 두 가지 청구를 한곳에서
//  - 추가 청구: 반출이 끝난 B/L에 붙이는 비용 (반납 지연료, 사후 작업비)
//  - 예상 청구 수동 발행: 자동 청구가 꺼져 있거나 아직 청구되지 않은 가입 화주 B/L
export default function NewInvoicePage() {
  const { state } = useLedger();
  const params = useSearchParams();
  if (!state) return <Loading />;
  const kind: Kind = params.get("type") === "main" ? "main" : "adj";
  const bl = params.get("bl") ?? "";
  // 종류·B/L이 바뀌면 폼을 새로 띄운다
  return <Form key={`${kind}-${bl}`} state={state} kind={kind} initialBl={bl} />;
}

function Form({ state, kind: initialKind, initialBl }: { state: LedgerState; kind: Kind; initialBl: string }) {
  const { act, busy } = useLedger();
  const router = useRouter();
  const me = state.carriers.find((c) => c.id === CARRIER_ID)!;

  // 추가 청구 대상: 반출이 끝난 원 청구서
  const released = state.invoices.filter((i) => i.kind === "MAIN" && i.carrierId === CARRIER_ID && i.releasedAt);
  // 예상 청구 대상: 가입 화주인데 아직 청구서가 없는 적하목록 B/L
  const unclaimed = state.manifest.filter(
    (m) => m.carrierId === CARRIER_ID && matchShipper(state, m) && !state.invoices.some((i) => i.kind === "MAIN" && i.bl === m.bl),
  );

  const [kind, setKind] = useState<Kind>(initialKind);
  const pickDefault = (k: Kind) =>
    k === "adj" ? (released.find((i) => i.bl === initialBl) ?? released[released.length - 1])?.bl ?? "" : (unclaimed.find((m) => m.bl === initialBl) ?? unclaimed[0])?.bl ?? "";
  const [bl, setBl] = useState(pickDefault(initialKind));
  const defaultLines = (k: Kind, b: string): ChargeLine[] => {
    if (k === "adj") {
      const p = released.find((i) => i.bl === b);
      // 터미널이 반납 지연을 통보했으면 요율표로 미리 계산
      if (p?.lateReturnDays) return [detentionLine(me, p.containers.length, p.lateReturnDays)];
      return [{ code: "DET", desc: "컨테이너 반납 지연료", amount: 0 }];
    }
    const m = state.manifest.find((x) => x.bl === b);
    return m ? tariffLines(me, m.containers) : [];
  };
  const [lines, setLines] = useState<ChargeLine[]>(defaultLines(initialKind, bl));
  const lateOf = (b: string) => released.find((i) => i.bl === b)?.lateReturnDays;
  const lateReason = (b: string) => (lateOf(b) ? `빈 컨테이너 반납 ${lateOf(b)}일 지연 (터미널 통보)` : "");
  const [reason, setReason] = useState(initialKind === "adj" ? lateReason(bl) : "");

  const switchKind = (k: Kind) => {
    const b = pickDefault(k);
    setKind(k);
    setBl(b);
    setLines(defaultLines(k, b));
  };
  const switchBl = (b: string) => {
    setBl(b);
    setLines(defaultLines(kind, b));
    if (kind === "adj") setReason(lateReason(b));
  };

  const parent = released.find((i) => i.bl === bl);
  const m = state.manifest.find((x) => x.bl === bl);
  const shipper = m ? matchShipper(state, m) : undefined;
  const total = sum(lines);
  const check = shipper ? ruleCheck(state, shipper, CARRIER_ID, lines) : null;
  const canSubmit = !!bl && total > 0 && lines.every((l) => l.amount >= 0) && (kind === "main" || reason.trim().length > 0);

  const setLine = (i: number, patch: Partial<ChargeLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    const clean = lines.filter((l) => l.amount > 0);
    const ok =
      kind === "adj"
        ? await act({ type: "add_charge", invoiceId: parent!.id, lines: clean, reason })
        : await act({ type: "issue_invoice", carrierId: CARRIER_ID, bl, lines: clean });
    if (ok) router.push(`/carrier/invoices/${bl}`);
  };

  const empty = kind === "adj" ? !released.length : !unclaimed.length;

  return (
    <main className="page" style={{ maxWidth: 980 }}>
      <Link href="/carrier/invoices" className="muted small">
        ← 청구서 목록
      </Link>
      <PageHead title="청구서 작성" desc="예상 청구와 보관료는 자동입니다. 여기서는 그 밖에 수동으로 청구할 때만 씁니다." />

      <div className="rolepick" role="radiogroup" aria-label="청구 종류" style={{ flexDirection: "row", flexWrap: "wrap" }}>
        <label style={{ flex: 1, minWidth: 280 }}>
          <input type="radio" name="kind" checked={kind === "adj"} onChange={() => switchKind("adj")} />
          <span style={{ display: "flex", flexDirection: "column" }}>
            <b>추가 청구</b>
            <span className="muted small">반출이 끝난 B/L에 붙이는 비용 · 반납 지연료, 사후 작업비</span>
          </span>
        </label>
        <label style={{ flex: 1, minWidth: 280 }}>
          <input type="radio" name="kind" checked={kind === "main"} onChange={() => switchKind("main")} />
          <span style={{ display: "flex", flexDirection: "column" }}>
            <b>예상 청구 수동 발행</b>
            <span className="muted small">
              {me.autoInvoice ? "자동 청구 전에 먼저 보내야 할 때" : "자동 청구가 꺼져 있을 때"} · 요율표로 미리 채움
            </span>
          </span>
        </label>
      </div>

      {empty ? (
        <div className="panel">
          <div className="empty">
            <b>{kind === "adj" ? "추가 청구할 수 있는 B/L이 없습니다" : "수동으로 청구할 B/L이 없습니다"}</b>
            <span className="small">
              {kind === "adj"
                ? "반출이 끝난 청구서에만 추가 청구할 수 있습니다."
                : "가입 화주의 B/L은 모두 청구되었습니다. 미가입 화주는 기존 방식으로 처리합니다."}
            </span>
          </div>
        </div>
      ) : (
        <div className="grid2">
          <div className="panel hero">
            <div className="grid2e">
              <div className="field">
                <label htmlFor="bl">B/L</label>
                <div className="inp">
                  <select id="bl" className="mono" value={bl} onChange={(e) => switchBl(e.target.value)}>
                    {kind === "adj"
                      ? released.map((i) => (
                          <option key={i.bl} value={i.bl}>
                            {i.bl} · 반출 {kst(i.releasedAt, false)}
                          </option>
                        ))
                      : unclaimed.map((x) => (
                          <option key={x.bl} value={x.bl}>
                            {x.bl} · 입항 {kst(x.eta, false)}
                          </option>
                        ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>화주 · 본선 (적하목록)</label>
                <div className="inp">
                  <span style={{ whiteSpace: "nowrap" }}>{shipper?.name}</span>
                  <span className="muted small" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {m?.vessel} {m?.voyage} · {m?.containers.length}대
                  </span>
                </div>
              </div>
            </div>

            <table className="wt">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>항목</th>
                  <th>내용</th>
                  <th className="r" style={{ width: 150 }}>
                    금액 (원)
                  </th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td>
                      <div className="inp">
                        <select
                          aria-label="항목"
                          value={l.code}
                          onChange={(e) => {
                            const it = ITEMS.find((x) => x.code === e.target.value)!;
                            setLine(i, { code: it.code, desc: it.desc });
                          }}
                        >
                          {ITEMS.map((it) => (
                            <option key={it.code} value={it.code}>
                              {it.code}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td>
                      <div className="inp">
                        <input aria-label="내용" value={l.desc} onChange={(e) => setLine(i, { desc: e.target.value })} />
                      </div>
                    </td>
                    <td>
                      <div className="inp">
                        <input
                          aria-label="금액"
                          className="num"
                          inputMode="numeric"
                          value={won(l.amount)}
                          onChange={(e) => setLine(i, { amount: Number(e.target.value.replace(/[^0-9]/g, "")) || 0 })}
                        />
                      </div>
                    </td>
                    <td>
                      <button className="btn sm ghost" aria-label="항목 삭제" disabled={lines.length <= 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              className="btn sm ghost"
              style={{ alignSelf: "flex-start" }}
              onClick={() => setLines((ls) => [...ls, { code: "ETC", desc: "추가 작업비", amount: 0 }])}
            >
              + 항목 추가
            </button>

            {kind === "adj" && (
              <div className="field">
                <label htmlFor="reason">사유 (화주에게 보임)</label>
                <div className="inp">
                  <input id="reason" placeholder="예: 빈 컨테이너 반납 4일 지연" value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
              </div>
            )}

            <div className="sum">
              <span>청구 금액</span>
              <span className="mid">{won(total)}원</span>
            </div>
          </div>

          <div className="col">
            <div className="panel">
              <div className="ph">
                <h4>보내면 어떻게 되나</h4>
              </div>
              {check && total > 0 ? (
                check.ok ? (
                  <span className="badge b-ok" style={{ alignSelf: "flex-start" }}>
                    화주 자동승인 규칙 통과 예상
                  </span>
                ) : (
                  <span className="badge b-warn" style={{ alignSelf: "flex-start" }}>
                    화주 승인 필요 · {check.reason}
                  </span>
                )
              ) : (
                <span className="muted small">금액을 넣으면 화주 규칙 통과 여부를 미리 보여 줍니다.</span>
              )}
              <p className="small muted">
                {kind === "adj"
                  ? "통과하면 화주 한도에서 바로 지급됩니다. 아니면 화주가 승인한 뒤 지급됩니다. 화주는 원 청구서와 별도로 상환합니다."
                  : "통과하면 화주 한도가 예상액의 120%만큼 예약되고, 입항하는 순간 지급과 D/O 발급이 함께 일어납니다."}
              </p>
              {kind === "adj" && parent && (
                <dl className="kv">
                  <dt>원 청구서</dt>
                  <dd className="num">{won(invoiceTotal(parent))}원</dd>
                  <dt>기존 추가 청구</dt>
                  <dd>{state.invoices.filter((i) => i.parentId === parent.id).length}건</dd>
                </dl>
              )}
            </div>
            <button className="btn pri lg block" disabled={busy || !canSubmit} onClick={submit}>
              {won(total)}원 {kind === "adj" ? "추가 청구" : "청구서 발행"}
            </button>
            {kind === "adj" && !reason.trim() && <p className="muted small">사유를 적어야 보낼 수 있습니다.</p>}
          </div>
        </div>
      )}
    </main>
  );
}
