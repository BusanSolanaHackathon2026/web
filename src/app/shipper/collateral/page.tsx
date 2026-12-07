"use client";

import { useState } from "react";
import { Loading, PageHead, SHIPPER_ID, StableToken } from "@/components/ui";
import { creditLine } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { LENDER, won } from "@/lib/labels";

// 화주 한도. 순서: 전체 한도 → 여신기관 승인 한도(0단계, 현재 범위) → 원화 스테이블코인 락업(2단계 로드맵).
export default function CollateralPage() {
  const { state, act, busy } = useLedger();
  const [lockAmt, setLockAmt] = useState("50000000");
  const [unlockAmt, setUnlockAmt] = useState("");
  if (!state) return <Loading />;
  const s = state.shippers[0];
  const c = creditLine(state, SHIPPER_ID);
  const ltvS = state.config.ltvBps.STABLE;
  const parse = (v: string) => Number(v.replace(/[^0-9]/g, "")) || 0;
  const preview = Math.floor((parse(lockAmt) * ltvS) / 10_000);
  const att = s.attestations[0];

  return (
    <main className="page">
        <PageHead title="한도" desc={`${LENDER}이 신용과 담보를 심사해 정한 한도 안에서 자유롭게 씁니다. 원화 스테이블코인 락업분은 로드맵입니다.`} />
        <div className="panel hero">
          <div className="ph">
            <h4>전체 한도</h4>
            <span className="sub">{LENDER} 승인 한도 + 락업분 (인정비율은 {LENDER}이 정함)</span>
          </div>
          <div className="bar" style={{ height: 16 }}>
            <span style={{ width: `${c.limit ? (c.securityValue / c.limit) * 100 : 0}%`, background: "var(--info)" }} />
            <span style={{ width: `${c.limit ? (c.stableValue / c.limit) * 100 : 0}%`, background: "var(--chain)" }} />
          </div>
          <div className="legend">
            <span><b style={{ background: "var(--info)" }} />{LENDER} 한도 {won(c.securityValue)}</span>
            <span><b style={{ background: "var(--chain)" }} />원화 스테이블코인 {won(c.stableValue)}</span>
          </div>
          <div className="sum">
            <span>합계</span>
            <span className="mid">{won(c.limit)}원</span>
          </div>
        </div>
        <div className="panel">
          <div className="ph">
            <h4>{LENDER} 한도</h4>
            <span className="badge b-gray">체인 밖 심사 · 승인 서명만</span>
          </div>
          <div className="row between">
            <b>{att.label}</b>
            <span className={`badge ${att.pledged ? "b-ok" : "b-crit"}`}>{att.pledged ? "한도 유효" : "한도 정지"}</span>
          </div>
          <dl className="kv">
            <dt>약정</dt>
            <dd>
              {att.attester} · 약정번호 {att.account}
            </dd>
            <dt>누가 정하나</dt>
            <dd>{att.attester}가 신용·담보 심사 후 한도 승인</dd>
            <dt>쓰는 방식</dt>
            <dd>한도 안에서 자유 인출 · 갚으면 복원</dd>
            <dt>체인에는</dt>
            <dd>{att.attester}가 서명한 승인 한도·만기만</dd>
            <dt>만기</dt>
            <dd>{att.expiresAt.slice(0, 10)}</dd>
          </dl>
          <div className="sum">
            <span>승인 한도</span>
            <span className="num">{won(c.securityValue)}원</span>
          </div>
          <p className="muted small">
            심사와 담보 관리는 {att.attester}의 업무입니다. 서비스는 {att.attester}의 승인 서명을 받아 한도에 반영만 합니다.
          </p>
        </div>

        <div className={`panel ${s.stableLocked ? "okp" : ""}`}>
          <div className="ph">
            <h4>지갑에서 바로 잠그는 담보</h4>
            <span className="badge b-gray">로드맵 · 규제 정비 후</span>
          </div>
          <div className="row between">
            <StableToken />
            {s.stableLocked ? <span className="badge b-chain">락업됨</span> : <span className="badge b-gray">아직 없음</span>}
          </div>
          <dl className="kv">
            <dt>있는 곳</dt>
            <dd>화주 솔라나 지갑 · 은행 등 인가 기관이 발행</dd>
            <dt>누가 묶나</dt>
            <dd>화주가 직접 · 지갑 서명 1회 · 즉시</dd>
            <dt>보관</dt>
            <dd>프로그램 락업 계정 · 우리 키로는 못 옮김</dd>
            <dt>해제</dt>
            <dd>갚을 돈이 없으면 화주가 직접</dd>
            <dt>연체 시</dt>
            <dd>유예 후 {LENDER}에 넘어감</dd>
          </dl>
          <div className="stack">
            <div className="row between">
              <span className="muted">잠긴 금액</span>
              <span className="num">
                {won(s.stableLocked)}원
              </span>
            </div>
            <div className="row between">
              <span className="muted">지갑 잔액 (자유롭게 사용)</span>
              <span className="num">{won(s.walletStable)}원</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="lock">잠글 수량 · 나머지는 지갑에 그대로</label>
            <div className="inp">
              <input id="lock" className="num" inputMode="numeric" value={won(parse(lockAmt))} onChange={(e) => setLockAmt(e.target.value)} />
              <span className="muted small">원</span>
            </div>
          </div>
          <div className="sum">
            <span>
              × 인정비율 {ltvS / 100}% ({LENDER} 기준)
            </span>
            <span className="num">+{won(preview)}원</span>
          </div>
          <div className="row">
            <button className="btn pri lg" disabled={busy || !parse(lockAmt)} onClick={() => act({ type: "lock_stable", amount: parse(lockAmt) })}>
              잠그기
            </button>
            <span className="muted small">서비스는 잠긴 자산을 옮길 수 없습니다</span>
          </div>
          {s.stableLocked > 0 && (
            <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <div className="field">
                <label htmlFor="unlock">해제할 수량</label>
                <div className="inp">
                  <input id="unlock" className="num" inputMode="numeric" placeholder="0" value={unlockAmt ? won(parse(unlockAmt)) : ""} onChange={(e) => setUnlockAmt(e.target.value)} />
                  <span className="muted small">원</span>
                </div>
              </div>
              <div className="row">
                <button className="btn" disabled={busy || !parse(unlockAmt)} onClick={async () => (await act({ type: "unlock_stable", amount: parse(unlockAmt) })) && setUnlockAmt("")}>
                  해제
                </button>
                <span className="muted small">해제 후에도 한도가 예약·대출 잔액을 덮어야 하고, 연체 중이면 안 됩니다</span>
              </div>
            </div>
          )}
        </div>
      </main>
  );
}
