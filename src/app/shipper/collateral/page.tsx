"use client";

import { useState } from "react";
import { Loading, PageHead, SHIPPER_ID } from "@/components/ui";
import { creditLine } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { LENDER, usdc, won } from "@/lib/labels";

// S2 담보 설정. 순서: 전체 한도 → 기관 담보(현재 범위) → 스테이블코인(규제 정비 후 로드맵). 결정 대기 W-3(스테이블코인 락업), W-7(수익증권 표현)에 따라 바뀔 수 있는 화면.
export default function CollateralPage() {
  const { state, act, busy } = useLedger();
  const [lockAmt, setLockAmt] = useState("37500");
  const [unlockAmt, setUnlockAmt] = useState("");
  if (!state) return <Loading />;
  const s = state.shippers[0];
  const c = creditLine(state, SHIPPER_ID);
  const ltvS = state.config.ltvBps.STABLE;
  const ltvR = state.config.ltvBps.SECURITY;
  const parse = (v: string) => Number(v.replace(/[^0-9]/g, "")) || 0;
  const fx = state.config.usdcKrw;
  const previewKrw = Math.round(parse(lockAmt) * fx);
  const preview = Math.floor((previewKrw * ltvS) / 10_000);
  const att = s.attestations[0];

  return (
    <main className="page">
        <PageHead title="담보" desc="담보는 종류마다 있는 곳과 묶는 방법이 다릅니다. 각 담보를 인정비율로 환산해 하나의 한도로 합칩니다." />
        <div className="panel hero">
          <div className="ph">
            <h4>전체 한도</h4>
            <span className="sub">담보마다 인정비율로 환산해 하나로 합칩니다</span>
          </div>
          <div className="bar" style={{ height: 16 }}>
            <span style={{ width: `${c.limit ? (c.securityValue / c.limit) * 100 : 0}%`, background: "var(--info)" }} />
            <span style={{ width: `${c.limit ? (c.stableValue / c.limit) * 100 : 0}%`, background: "var(--chain)" }} />
          </div>
          <div className="legend">
            <span><b style={{ background: "var(--info)" }} />수익증권 {won(c.securityValue)}</span>
            <span><b style={{ background: "var(--chain)" }} />USDC {won(c.stableValue)}</span>
          </div>
          <div className="sum">
            <span>합계</span>
            <span className="mid">{won(c.limit)}원</span>
          </div>
        </div>
        <div className="panel">
          <div className="ph">
            <h4>기관이 보관하는 담보</h4>
            <span className="badge b-gray">체인 밖 · 증명만</span>
          </div>
          <div className="row between">
            <b>{att.label}</b>
            <span className="badge b-ok">{att.pledged ? "질권 설정됨" : "질권 없음"}</span>
          </div>
          <dl className="kv">
            <dt>있는 곳</dt>
            <dd>
              {att.attester} 계좌 {att.account}
            </dd>
            <dt>누가 묶나</dt>
            <dd>{att.attester}가 질권 설정 · 수 영업일</dd>
            <dt>체인에는</dt>
            <dd>{att.attester}가 서명한 평가액·질권 증명만</dd>
            <dt>연체 시</dt>
            <dd>{att.attester}가 질권 실행</dd>
          </dl>
          <div className="row between">
            <span className="muted">평가액 (계좌에 그대로 · 배당은 화주)</span>
            <span className="num">{won(att.value)}</span>
          </div>
          <div className="sum">
            <span>
              × 인정비율 {ltvR / 100}% ({LENDER} 기준)
            </span>
            <span className="num">{won(c.securityValue)}원</span>
          </div>
          <p className="muted small">
            질권 설정과 해지는 {att.attester}에서 진행합니다. 서비스는 이 자산에 접근할 수 없고, {att.attester}의 증명을 받아
            한도에 반영만 합니다.
          </p>
        </div>

        <div className={`panel ${s.stableLocked ? "okp" : ""}`}>
          <div className="ph">
            <h4>지갑에서 바로 잠그는 담보</h4>
            <span className="badge b-gray">로드맵 · 규제 정비 후</span>
          </div>
          <div className="row between">
            <b>USDC (스테이블코인)</b>
            {s.stableLocked ? <span className="badge b-chain">락업됨</span> : <span className="badge b-gray">아직 없음</span>}
          </div>
          <dl className="kv">
            <dt>있는 곳</dt>
            <dd>화주 솔라나 지갑 (Circle 발행 USDC)</dd>
            <dt>누가 묶나</dt>
            <dd>화주가 직접 · 지갑 서명 1회 · 즉시</dd>
            <dt>보관</dt>
            <dd>프로그램 락업 계정 · 우리 키로는 못 옮김</dd>
            <dt>해제</dt>
            <dd>갚을 돈이 없으면 화주가 직접</dd>
            <dt>연체 시</dt>
            <dd>유예 후 {LENDER}에 넘어감</dd>
            <dt>원화 환산</dt>
            <dd>환율 오라클 · 1 USDC = {won(fx)}원 · 환율이 바뀌면 한도도 다시 계산</dd>
          </dl>
          <div className="stack">
            <div className="row between">
              <span className="muted">잠긴 금액</span>
              <span className="num">
                {usdc(s.stableLocked)} USDC <span className="muted small">≈ {won(c.stableKrw)}원</span>
              </span>
            </div>
            <div className="row between">
              <span className="muted">지갑 잔액 (자유롭게 사용)</span>
              <span className="num">{usdc(s.walletStable)} USDC</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="lock">잠글 수량 · 나머지는 지갑에 그대로</label>
            <div className="inp">
              <input id="lock" className="num" inputMode="numeric" value={usdc(parse(lockAmt))} onChange={(e) => setLockAmt(e.target.value)} />
              <span className="muted small">USDC</span>
            </div>
          </div>
          <div className="row between">
            <span className="muted">× 환율 {won(fx)}원</span>
            <span className="num">{won(previewKrw)}원</span>
          </div>
          <div className="sum">
            <span>
              × 인정비율 {ltvS / 100}% ({LENDER} 기준 · 환율 변동 감안)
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
                  <input id="unlock" className="num" inputMode="numeric" placeholder="0" value={unlockAmt ? usdc(parse(unlockAmt)) : ""} onChange={(e) => setUnlockAmt(e.target.value)} />
                  <span className="muted small">USDC</span>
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
