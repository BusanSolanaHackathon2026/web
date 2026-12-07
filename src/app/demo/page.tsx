"use client";

import { Fragment, useState } from "react";
import { Loading, PageHead } from "@/components/ui";
import { creditLine, matchShipper } from "@/lib/domain/engine";
import { CONSIGNEES, SCENARIOS, TIME_PRESETS } from "@/lib/domain/seed";
import type { Action, ContainerSize, LedgerState } from "@/lib/domain/types";
import { useLedger } from "@/lib/client/ledger";
import { LENDER, kst, won } from "@/lib/labels";

const LANE: Record<string, [string, string]> = {
  wallet: ["지갑", "l-wallet"],
  prog: ["프로그램", "l-prog"],
  srv: ["서버", "l-srv"],
  oracle: ["오라클", "l-oracle"],
  idx: ["인덱서", "l-idx"],
  inst: ["기관", "l-inst"],
  chain: ["Solana", "l-chain"],
};

const KST = 9 * 3_600_000;
// datetime-local(KST) ↔ ISO
const toLocal = (iso: string) => new Date(Date.parse(iso) + KST).toISOString().slice(0, 16);
const fromLocal = (v: string) => new Date(Date.parse(v + ":00Z") - KST).toISOString();

// 데모 컨트롤 = 외부 시스템 시뮬레이터.
// 서비스 화면에는 없는 "밖에서 들어오는 데이터"를 출처별로 넣는다. 운영에서는 각 기관 시스템이 서명해 보낸다.
export default function DemoPage() {
  const { state, act, busy } = useLedger();
  const [running, setRunning] = useState<string | null>(null);
  if (!state) return <Loading />;

  const jump = async (label: string, actions: Action[]) => {
    if (!confirm(`"${label}" 장면으로 이동할까요? 지금 상태는 지워지고 처음부터 다시 실행합니다.`)) return;
    setRunning(label);
    await act({ type: "batch", actions });
    setRunning(null);
  };

  return (
    <main className="page">
      <PageHead title="데모 컨트롤" desc="외부 시스템이 보내는 데이터를 대신 넣는 화면입니다. 서비스 메뉴에는 노출되지 않습니다." />

      <div className="panel hero">
        <div className="ph">
          <h4>장면으로 이동</h4>
          <span className="sub">발표 중 꼬이면 여기서 원하는 장면으로 바로</span>
        </div>
        <div className="scenes">
          {SCENARIOS.map((s, i) => (
            <button key={s.label} className="scene" disabled={busy} onClick={() => jump(s.label, s.actions)}>
              <span className="n">{i}</span>
              <b>{running === s.label ? "이동 중…" : s.label}</b>
              <small>{s.desc}</small>
            </button>
          ))}
        </div>
        <div className="row between">
          <div className="row">
            <span className="muted small">데모 시계</span>
            <span className="chip num">{kst(state.now)}</span>
            <button className="btn sm" disabled={busy} onClick={() => act({ type: "advance_time", hours: 1 })}>
              +1시간
            </button>
            <button className="btn sm" disabled={busy} onClick={() => act({ type: "advance_time", hours: 24 })}>
              +1일
            </button>
          </div>
          <select
            className="btn sm"
            aria-label="시계 프리셋"
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && act({ type: "set_time", at: e.target.value })}
          >
            <option value="">시각으로 이동…</option>
            {TIME_PRESETS.map((p) => (
              <option key={p.at} value={p.at}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <p className="muted small">
          devnet 시계는 바꿀 수 없어서 Config.demo_time_offset으로 시간을 옮깁니다 (D-3). 시계를 옮기면 입항 5일 전 자동 청구, 만기·연체도 함께
          판단됩니다.
        </p>
      </div>

      {state.chain && <ChainPanel state={state} />}

      <div className="grid2">
        <div className="col">
          <CarrierSystem state={state} />
          <PortMis state={state} />
          <Lender state={state} />
          <Terminal state={state} />
          <MoneyFlow state={state} />
        </div>
        <div className="panel log" style={{ position: "sticky", top: 74 }}>
          <div className="ph">
            <h4>백단에서 일어난 일</h4>
            <span className="sub">최신이 위</span>
          </div>
          <ol>
            {[...state.log].reverse().map((l) => (
              <li key={l.seq}>
                <span className="s">{kst(l.at)}</span>
                <span className={`lane ${LANE[l.lane][1]}`}>{LANE[l.lane][0]}</span>
                <span>
                  {l.text} {l.ix && <span className="ix">{l.ix}</span>}{" "}
                  {l.tx && state.chain && (
                    <a className="ix-tx" href={`https://explorer.solana.com/tx/${l.tx}${state.chain.explorer}`} target="_blank" rel="noreferrer">
                      {l.tx.slice(0, 8)}…
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </main>
  );
}

// 체인 모드 (LEDGER=chain): 어느 클러스터·프로그램에 붙어 있는지, 지금 단계·정산 모드
function ChainPanel({ state }: { state: LedgerState }) {
  const { act, busy } = useLedger();
  const c = state.chain!;
  const transfer = c.settleMode === "TRANSFER";
  return (
    <div className="panel">
      <div className="ph">
        <h4>Solana 연결</h4>
        <span className="badge b-chain">{c.cluster}</span>
      </div>
      <dl className="kv">
        <dt>프로그램</dt>
        <dd className="mono small">
          <a className="ix-tx" href={`https://explorer.solana.com/address/${c.programId}${c.explorer}`} target="_blank" rel="noreferrer">
            {c.programId}
          </a>
        </dd>
        <dt>정산 모드</dt>
        <dd>
          {transfer ? "3단계 · 실제 이체 (D&D Pass 유동성 풀 → 선사 토큰 계정)" : "0~2단계 · 기록 (여신기관이 체인 밖에서 지급하고 서명으로 확인)"} · Config.phase {c.phase}
        </dd>
        {transfer && c.pool && (
          <>
            <dt>유동성 풀</dt>
            <dd className="num">
              금고 {won(c.pool.vault)} · 빌려준 원금 {won(c.pool.lent)} · 지분 {won(c.pool.shares)}
              <span className="muted small"> · 자금은 공급자(금융기관·투자자) 것, 상환 이자도 공급자 몫. 프로토콜은 선사 수수료만</span>
            </dd>
          </>
        )}
      </dl>
      {c.error && <p className="small" style={{ color: "var(--crit)" }}>{c.error}</p>}
      <div className="row">
        <button className="btn sm" disabled={busy || !transfer} onClick={() => act({ type: "chain_mode", phase: 2, settleMode: "RECORD" })}>
          0~2단계 · 기록
        </button>
        <button className="btn sm" disabled={busy || transfer} onClick={() => act({ type: "chain_mode", phase: 3, settleMode: "TRANSFER" })}>
          3단계 · 실제 이체
        </button>
        <span className="muted small">모든 단계가 instruction 하나에 대응합니다. 로그의 tx를 누르면 Explorer에서 확인할 수 있습니다.</span>
      </div>
    </div>
  );
}

function Source({ title, who, ops, children }: { title: string; who: string; ops: string; children: React.ReactNode }) {
  return (
    <section className="panel source">
      <div className="ph">
        <h4>{title}</h4>
        <span className="badge b-gray">{who}</span>
      </div>
      <p className="ops">운영에서는: {ops}</p>
      {children}
    </section>
  );
}

// 선사 시스템: 적하목록 B/L 추가, 입항 예정일 변경
function CarrierSystem({ state }: { state: LedgerState }) {
  const { act, busy } = useLedger();
  let n = 60;
  while (state.manifest.some((m) => m.bl === `HNLU2611E${String(n).padStart(4, "0")}`)) n++;
  const next = `HNLU2611E${String(n).padStart(4, "0")}`;
  const [consignee, setConsignee] = useState(0);
  const [vessel, setVessel] = useState("HAEUN PIONEER|2611E");
  const [eta, setEta] = useState(toLocal("2026-12-02T21:00:00.000Z"));
  const [n40, setN40] = useState(1);
  const [n20, setN20] = useState(0);
  const [etaBl, setEtaBl] = useState("");
  const [etaNew, setEtaNew] = useState("");

  const add = () => {
    const [v, voy] = vessel.split("|");
    const seq = state.manifest.reduce((a, m) => a + m.containers.length, 0);
    const mk = (size: ContainerSize, i: number) => ({ no: `HNLU7${String(seq + i).padStart(6, "0")}`, size });
    const containers = [...Array.from({ length: n40 }, (_, i) => mk("40", i)), ...Array.from({ length: n20 }, (_, i) => mk("20", n40 + i))];
    act({
      type: "manifest_add",
      entry: {
        bl: next,
        blType: "SURRENDER",
        carrierId: "haeun",
        consigneeName: CONSIGNEES[consignee].name,
        consigneeBizNo: CONSIGNEES[consignee].bizNo,
        vessel: v,
        voyage: voy,
        eta: fromLocal(eta),
        cargo: "일반 화물",
        containers,
      },
    });
  };
  const pending = state.manifest.filter((m) => !state.vesselArrivals[m.vessel]);
  const pick = etaBl || pending[0]?.bl || "";

  return (
    <Source title="선사 시스템 · 적하목록" who="해운라인" ops="선사 운영 시스템이 적하목록(관세청 제출 자료와 같은 원본)을 연동하고, 시스템 키로 서명">
      <div className="grid2e">
        <div className="field">
          <label htmlFor="cn">수하인</label>
          <div className="inp">
            <select id="cn" value={consignee} onChange={(e) => setConsignee(Number(e.target.value))}>
              {CONSIGNEES.map((c, i) => (
                <option key={c.bizNo} value={i}>
                  {c.name} {i === 0 ? "(가입)" : "(미가입)"}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="vs">본선 · 항차</label>
          <div className="inp">
            <select id="vs" value={vessel} onChange={(e) => setVessel(e.target.value)}>
              <option value="HAEUN PIONEER|2611E">HAEUN PIONEER 2611E</option>
              <option value="HAEUN GLORY|2612E">HAEUN GLORY 2612E</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="eta">입항 예정 (KST)</label>
          <div className="inp">
            <input id="eta" type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>컨테이너 40ft / 20ft</label>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <div className="inp" style={{ flex: 1 }}>
              <input aria-label="40ft 수" className="num" inputMode="numeric" value={n40} onChange={(e) => setN40(Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 0))} />
            </div>
            <div className="inp" style={{ flex: 1 }}>
              <input aria-label="20ft 수" className="num" inputMode="numeric" value={n20} onChange={(e) => setN20(Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 0))} />
            </div>
          </div>
        </div>
      </div>
      <button className="btn" disabled={busy || n40 + n20 === 0} onClick={add}>
        적하목록에 {next} 보내기
      </button>
      <p className="muted small">가입 화주이고 입항 5일 전이 지났으면 즉시 예상 청구서가 자동 발행됩니다.</p>

      {pending.length > 0 && (
        <div className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <b className="small">입항 예정일 변경</b>
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <div className="inp" style={{ flex: 1 }}>
              <select aria-label="B/L" value={pick} onChange={(e) => setEtaBl(e.target.value)}>
                {pending.map((m) => (
                  <option key={m.bl} value={m.bl}>
                    {m.bl} · {kst(m.eta)}
                  </option>
                ))}
              </select>
            </div>
            <div className="inp" style={{ flex: 1 }}>
              <input aria-label="새 입항 예정" type="datetime-local" value={etaNew} onChange={(e) => setEtaNew(e.target.value)} />
            </div>
            <button className="btn" disabled={busy || !etaNew || !pick} onClick={() => act({ type: "manifest_eta", bl: pick, eta: fromLocal(etaNew) })}>
              변경
            </button>
          </div>
        </div>
      )}
    </Source>
  );
}

// PORT-MIS: 본선 입항
function PortMis({ state }: { state: LedgerState }) {
  const { act, busy } = useLedger();
  const vessels = [...new Set(state.manifest.map((m) => m.vessel))];
  return (
    <Source title="PORT-MIS · 입항 오라클" who="항만운영정보시스템" ops="오라클이 PORT-MIS 입항·접안 정보를 읽어 서명. 지급과 D/O 발급이 같은 트랜잭션으로 실행">
      {vessels.map((v) => {
        const at = state.vesselArrivals[v];
        const reserved = state.invoices.filter((i) => i.kind === "MAIN" && i.vessel === v && i.status === "RESERVED").length;
        const waiting = state.invoices.filter((i) => i.kind === "MAIN" && i.vessel === v && i.status === "PENDING_APPROVAL").length;
        const eta = state.manifest.find((m) => m.vessel === v)?.eta ?? null;
        return (
          <div className="item" key={v}>
            <div className="grow">
              <b>{v}</b>
              <div className="muted small">
                {at ? `입항 ${kst(at)}` : `입항 예정 ${kst(eta)}`} · 지급 대기 {reserved}건{waiting ? ` · 승인 대기 ${waiting}건(지급 안 됨)` : ""}
              </div>
            </div>
            {at && !reserved ? (
              <span className="badge b-ok">입항 완료</span>
            ) : (
              <button className="btn acc sm" disabled={busy} onClick={() => act({ type: "attest_arrival", vessel: v })}>
                입항 이벤트
              </button>
            )}
          </div>
        );
      })}
    </Source>
  );
}

// 여신기관: 승인 한도 · 정지/재개
function Lender({ state }: { state: LedgerState }) {
  const { act, busy } = useLedger();
  const s = state.shippers[0];
  const a = s.attestations[0];
  const c = creditLine(state, s.id);
  const [value, setValue] = useState<number | null>(null);
  const v = value ?? a.value;
  return (
    <Source title="여신기관 · 한도 승인" who={a.attester} ops="여신기관이 신용·담보를 심사해 승인 한도를 서명해 올림. 우리는 심사·담보에 관여하지 않음">
      <dl className="kv">
        <dt>{a.label}</dt>
        <dd>
          승인 {won(a.value)} · {a.pledged ? "유효" : "정지"}
        </dd>
        <dt>화주 한도</dt>
        <dd className="num">
          전체 {won(c.limit)} · 가용 {won(c.available)}
        </dd>
      </dl>
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <div className="inp" style={{ flex: 1 }}>
          <input aria-label="새 승인 한도" className="num" inputMode="numeric" value={won(v)} onChange={(e) => setValue(Number(e.target.value.replace(/\D/g, "")) || 0)} />
          <span className="muted">원</span>
        </div>
        <button className="btn" disabled={busy || v === a.value} onClick={() => act({ type: "attest_value", attestationId: a.id, value: v }).then(() => setValue(null))}>
          한도 변경
        </button>
      </div>
      <div className="row">
        <button className="btn sm ghost" disabled={busy} onClick={() => setValue(Math.round(a.value * 0.7))}>
          30% 축소로 채우기
        </button>
        <button className="btn sm ghost" disabled={busy} onClick={() => act({ type: "attest_pledge", attestationId: a.id, pledged: !a.pledged })}>
          한도 {a.pledged ? "정지" : "재개"}
        </button>
      </div>
    </Source>
  );
}

// 터미널: 빈 컨테이너 반납 지연
function Terminal({ state }: { state: LedgerState }) {
  const { act, busy } = useLedger();
  const released = state.invoices.filter((i) => i.kind === "MAIN" && i.releasedAt);
  const [days, setDays] = useState(3);
  return (
    <Source title="터미널 · 컨테이너 반납" who="신항 3부두" ops="터미널 운영 시스템이 빈 컨테이너 반납 시각을 보내고, 무료 기간을 넘으면 선사에 통보">
      {released.length ? (
        released.map((i) => (
          <div className="item" key={i.id}>
            <div className="grow">
              <span className="mono">{i.bl}</span>
              <div className="muted small">
                반출 {kst(i.releasedAt)} · {i.lateReturnDays ? `반납 ${i.lateReturnDays}일 지연 통보됨` : "반납 대기"}
              </div>
            </div>
            <div className="inp" style={{ width: 70 }}>
              <input aria-label="지연 일수" className="num" inputMode="numeric" value={days} onChange={(e) => setDays(Number(e.target.value.replace(/\D/g, "")) || 1)} />
              <span className="muted small">일</span>
            </div>
            <button className="btn sm" disabled={busy} onClick={() => act({ type: "container_late", invoiceId: i.id, days })}>
              지연 통보
            </button>
          </div>
        ))
      ) : (
        <p className="muted small">반출된 컨테이너가 없습니다.</p>
      )}
    </Source>
  );
}

function MoneyFlow({ state }: { state: LedgerState }) {
  const unregistered = state.manifest.filter((m) => !matchShipper(state, m)).length;
  return (
    <section className="panel">
      <div className="ph">
        <h4>돈의 흐름 (누계)</h4>
      </div>
      <dl className="kv">
        <dt>{LENDER} → 선사 지급</dt>
        <dd className="num">{won(state.lenderDisbursed)}</dd>
        <dt>화주 → {LENDER} 상환</dt>
        <dd className="num">{won(state.lenderRepaid)}</dd>
        <dt>플랫폼 거래 수수료</dt>
        <dd className="num">{won(state.platformFees)}</dd>
        {state.carriers.map((c) => (
          <Fragment key={c.id}>
            <dt>{c.name} 수령</dt>
            <dd className="num">{won(c.received)}</dd>
          </Fragment>
        ))}
        <dt>적하목록</dt>
        <dd>
          {state.manifest.length}건 (미가입 {unregistered}건)
        </dd>
      </dl>
    </section>
  );
}
