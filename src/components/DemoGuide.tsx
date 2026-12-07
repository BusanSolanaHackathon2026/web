"use client";

// 데모 안내 카드 (우측 하단): 지금 데모 상태를 보고 "지금 할 일"과 "다음 단계"를 알려 준다.
// 누른 기록이 아니라 원장 상태로 단계를 정하므로, 장면 이동으로 건너뛰어도 맞게 나온다.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLedger } from "@/lib/client/ledger";
import { SCENARIOS, TIME_PRESETS } from "@/lib/domain/seed";
import type { Action, LedgerState } from "@/lib/domain/types";

interface Step {
  title: string;
  how: string;
  /** 이 시각보다 이르면 먼저 데모 시계를 옮긴다 (TIME_PRESETS 라벨 일부) */
  time?: string;
  href?: string;
  go?: string;
  start?: boolean;
  /** 카드 버튼이 바로 실행하는 액션 (시계를 맞춘 뒤) */
  action?: Action;
  /** 선택 단계: 건너뛸 때 갈 화면 */
  skip?: { label: string; href: string };
}

const preset = (part: string) =>
  TIME_PRESETS.find((p) => p.label.includes(part));

function steps(bl: string | null, vessel: string | null): Step[] {
  return [
    {
      title: "데모 시작",
      how: "새 데모 실행을 만듭니다. 여신기관 한도 6,000만 원만 승인된 상태에서 시작합니다.",
      start: true,
      go: "처음부터 시작",
    },
    {
      title: "원화 스테이블코인 락업 (로드맵 2단계)",
      how: "화주가 원화 스테이블코인을 프로그램 금고에 잠그면 인정비율만큼 한도가 늘어납니다. 토큰이 실제로 금고로 이체됩니다.",
      href: "/shipper/collateral",
      action: { type: "lock_stable", amount: 50_000_000 },
      go: "원화 스테이블코인 잠그기",
    },
    {
      title: "자동승인 규칙 저장",
      how: "화주가 거래 선사·항목·건당 상한을 정해 둡니다. 「규칙 저장」을 누르세요.",
      href: "/shipper/rules",
      go: "규칙 화면으로",
    },
    {
      title: "선사 자동 청구 (11/28)",
      how: "시계를 11/28로 옮기면 선사 시스템이 예상 청구서를 발행하고, 규칙을 통과해 한도에서 예약됩니다.",
      time: "선사 자동 청구",
      href: "/shipper/shipments",
      go: "11/28로 이동",
    },
    {
      title: "입항 → 지급 + D/O",
      how: "입항 오라클이 입항을 서명하면 선사 지급과 D/O 발급이 트랜잭션 한 건으로 처리됩니다. 아래 버튼을 누르세요. 결과 tx는 체인 기록에 쌓입니다.",
      time: "입항",
      action: vessel ? { type: "attest_arrival", vessel } : undefined,
      go: "입항 이벤트 (12/03 06:12)",
    },
    {
      title: "게이트 반출",
      how: "반출 대기 목록에서 D/O를 고르고, 컨테이너를 모두 확인한 뒤 「반출 처리」를 누르세요. 같은 D/O는 다시 쓸 수 없습니다.",
      time: "반출",
      href: "/gate",
      go: "12/09 게이트로",
    },
    {
      title: "선사 최종 확정",
      how: "보관료가 자동 계산되어 있습니다. 「확인하고 확정」을 누르세요.",
      time: "확정",
      href: bl ? `/carrier/invoices/${bl}` : "/carrier/invoices",
      go: "선사 화면으로",
    },
    {
      title: "화주 상환 (만기)",
      how: "「…원 상환하기」를 누르면 원금과 이자를 갚고 한도가 복원됩니다.",
      time: "만기",
      href: "/shipper/repay",
      go: "12/13 만기로",
    },
    {
      title: "완료",
      how: "청구부터 입항 지급, 반출, 확정, 상환까지 끝났습니다. 아래 체인 기록에서 각 트랜잭션을 Explorer로 확인할 수 있습니다.",
      start: true,
      go: "처음부터 다시",
    },
  ];
}

export function currentStep(s: LedgerState): {
  index: number;
  bl: string | null;
  vessel: string | null;
} {
  const shipper = s.shippers[0];
  const inv =
    s.invoices.find((i) => i.kind === "MAIN" && i.shipperId === shipper?.id) ??
    null;
  const bl = inv?.bl ?? null;
  const vessel = inv?.vessel ?? null;
  if (s.chain?.error?.includes("장면 0")) return { index: 0, bl, vessel };
  if (!shipper?.rule && !inv && !shipper?.stableLocked)
    return { index: 1, bl, vessel };
  if (!shipper?.rule) return { index: 2, bl, vessel };
  if (!inv || inv.status === "PENDING_APPROVAL")
    return { index: 3, bl, vessel };
  if (inv.status === "RESERVED") return { index: 4, bl, vessel };
  const d = s.dos.find((x) => x.bl === inv.bl);
  if (inv.status === "DO_ISSUED" || (d && d.status === "ISSUED"))
    return { index: 5, bl, vessel };
  if (inv.status === "RELEASED") return { index: 6, bl, vessel };
  if (inv.status === "SETTLED" || inv.status === "OVERDUE")
    return { index: 7, bl, vessel };
  return { index: 8, bl, vessel };
}

export function DemoGuide() {
  const { state, act, busy } = useLedger();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [allTx, setAllTx] = useState(false);
  if (!state) return null;
  // 이번 실행의 체인 트랜잭션 (데모 시계 이동은 뺀다), 최신이 위
  const txs = state.chain
    ? [...state.log].filter((l) => l.tx && l.ix !== "set_params").reverse()
    : [];
  const shown = allTx ? txs : txs.slice(0, 3);
  const { index, bl, vessel } = currentStep(state);
  const list = steps(bl, vessel);
  const step = list[index];
  const next = list[index + 1];

  const run = async () => {
    if (step.start) {
      if (!confirm("새 데모 실행을 시작할까요? 지금 상태는 지워집니다."))
        return;
      await act({ type: "batch", actions: SCENARIOS[0].actions });
      return;
    }
    const p = step.time ? preset(step.time) : undefined;
    if (p && Date.parse(state.now) < Date.parse(p.at)) {
      if (!(await act({ type: "set_time", at: p.at }))) return;
    }
    if (step.href) router.push(step.href);
    if (step.action) await act(step.action);
  };

  if (!open) {
    return (
      <button
        className="guide-pill"
        onClick={() => setOpen(true)}
        aria-label="데모 안내 열기"
      >
        데모 안내 · {index}/{list.length - 1}
      </button>
    );
  }
  return (
    <aside className="guide" aria-label="데모 안내">
      <div className="guide-head">
        <span className="muted small">
          데모 안내 · {index}/{list.length - 1}
        </span>
        <button
          className="btn sm ghost"
          onClick={() => setOpen(false)}
          aria-label="데모 안내 접기"
        >
          접기
        </button>
      </div>
      <div className="guide-bar" aria-hidden>
        <span style={{ width: `${(index / (list.length - 1)) * 100}%` }} />
      </div>
      <b>{step.title}</b>
      <p className="small">{step.how}</p>
      {step.go && (
        <button className="btn pri sm" disabled={busy} onClick={run}>
          {busy ? "처리 중…" : step.go}
        </button>
      )}
      {step.skip && (
        <Link className="small" href={step.skip.href}>
          {step.skip.label}
        </Link>
      )}
      {next && <p className="muted small">다음: {next.title}</p>}
      {txs.length > 0 && (
        <div className="guide-tx">
          <div className="guide-head">
            <span className="muted small">
              이번 실행의 체인 기록 · {txs.length}건
            </span>
            {txs.length > 3 && (
              <button className="btn sm ghost" onClick={() => setAllTx(!allTx)}>
                {allTx ? "줄이기" : "전체"}
              </button>
            )}
          </div>
          <ol>
            {shown.map((l) => (
              <li key={l.seq}>
                <span className="t">{l.text}</span>
                <a
                  className="ix-tx"
                  href={`https://explorer.solana.com/tx/${l.tx}${state.chain!.explorer}`}
                  target="_blank"
                  rel="noreferrer"
                  title={l.ix}
                >
                  {l.tx!.slice(0, 6)}…
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
      {index > 0 && index < list.length - 1 && (
        <p className="muted small">
          막히면 <Link href="/demo">데모 컨트롤</Link>의 「장면으로 이동」으로
          원하는 장면에 바로 갈 수 있습니다.
        </p>
      )}
    </aside>
  );
}
