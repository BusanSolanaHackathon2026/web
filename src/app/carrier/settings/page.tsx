"use client";

import { useState } from "react";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead } from "@/components/ui";
import { useLedger } from "@/lib/client/ledger";
import { won } from "@/lib/labels";

// 선사 설정: 예상 청구 자동 발행, D/O 자동 발급, 요율표
export default function CarrierSettingsPage() {
  const { state } = useLedger();
  if (!state) return <Loading />;
  const me = state.carriers.find((c) => c.id === CARRIER_ID)!;
  return <SettingsForm key={`${me.autoInvoice}-${me.leadDays}`} />;
}

function SettingsForm() {
  const { state, act, busy } = useLedger();
  const me = state!.carriers.find((c) => c.id === CARRIER_ID)!;
  const [enabled, setEnabled] = useState(me.autoInvoice);
  const [lead, setLead] = useState(me.leadDays);
  const dirty = enabled !== me.autoInvoice || lead !== me.leadDays;
  const t = me.tariff;

  return (
    <main className="page narrow" style={{ maxWidth: 820 }}>
      <PageHead title="설정" desc="한 번 켜 두면 예상 청구와 D/O 발급은 사람이 하지 않습니다. 선사가 직접 하는 일은 반출 후 최종 금액 확정뿐입니다." />

      <div className="panel">
        <div className="ph">
          <h4>예상 청구서 자동 발행</h4>
          <label className="switch">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span aria-hidden />
            {enabled ? "켜짐" : "꺼짐"}
          </label>
        </div>
        <p className="muted small">
          적하목록에서 플랫폼 가입 화주(사업자번호 일치)의 B/L을 찾아, 요율표로 계산한 예상 청구서를 선사 시스템 키로 서명해 보냅니다.
        </p>
        <div className="field" style={{ maxWidth: 260 }}>
          <label htmlFor="lead">발행 시점</label>
          <div className="inp">
            <span className="muted">입항</span>
            <input id="lead" className="num" inputMode="numeric" value={lead} disabled={!enabled} onChange={(e) => setLead(Number(e.target.value.replace(/[^0-9]/g, "")) || 1)} />
            <span className="muted">일 전</span>
          </div>
        </div>
        <div className="row">
          <button className="btn pri" disabled={busy || !dirty} onClick={() => act({ type: "set_auto_invoice", carrierId: me.id, enabled, leadDays: lead })}>
            저장
          </button>
          {!dirty && <span className="muted small">저장됨</span>}
        </div>
      </div>

      <div className="panel">
        <div className="ph">
          <h4>D/O 자동 발급</h4>
          <span className="badge b-chain">항상 켜짐</span>
        </div>
        <p className="muted small">
          입항이 확인되고 지급이 이뤄지는 같은 트랜잭션에서 D/O가 발급됩니다. 돈이 들어오지 않은 건에는 D/O가 나가지 않습니다.
        </p>
      </div>

      <div className="panel">
        <div className="ph">
          <h4>요율표</h4>
          <span className="badge b-gray">선사 시스템 연동</span>
        </div>
        <table className="wt">
          <thead>
            <tr>
              <th>항목</th>
              <th>기준</th>
              <th className="r">금액 (원)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td className="mono">THC</td><td>터미널 조작료 · 40ft / 20ft</td><td className="r num">{won(t.thc["40"])} / {won(t.thc["20"])}</td></tr>
            <tr><td className="mono">DOC</td><td>서류 발급비 · B/L당</td><td className="r num">{won(t.doc)}</td></tr>
            <tr><td className="mono">WHF</td><td>화물입항료 · 컨테이너당</td><td className="r num">{won(t.whf)}</td></tr>
            <tr><td className="mono">CCF</td><td>컨테이너 청소비 · 컨테이너당</td><td className="r num">{won(t.ccf)}</td></tr>
            <tr><td className="mono">STG</td><td>보관료 · 컨테이너·일당 (최종 확정 때)</td><td className="r num">{won(t.stgPerDay)}</td></tr>
          </tbody>
        </table>
        <p className="muted small">요율 변경은 선사 운영 시스템에서 합니다. 이미 발행된 청구서에는 영향이 없습니다.</p>
      </div>
    </main>
  );
}
