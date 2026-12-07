import "server-only";
import { apply } from "@/lib/domain/engine";
import { seedState } from "@/lib/domain/seed";
import type { Action, LedgerState, LogEntry } from "@/lib/domain/types";
import { chainReset, chainSetMode, chainSync, chainView } from "./chain";

// 원장 상태 하나를 서버 메모리에 둔다. 여러 탭(화주/선사/게이트)이 같은 상태를 본다.
// dev 서버 핫리로드에도 유지되도록 globalThis에 둔다. 서버를 재시작하면 초기화된다.
// 상태 모양(types.ts)을 바꾸면 SCHEMA를 올린다. 핫리로드 중에도 옛 모양의 상태를 버리고 새로 시작한다.
//
// LEDGER=chain 이면 Solana 프로그램이 기준이다 (lib/server/chain.ts):
//   쓰기 = 엔진으로 검증 → 바뀐 부분을 instruction으로 전송 (실패하면 취소)
//   읽기 = 엔진 상태 + 체인 계정 값으로 덮어쓰기
const SCHEMA = 8;
export const CHAIN = process.env.LEDGER === "chain";
const g = globalThis as unknown as { __ledger?: LedgerState; __schema?: number; __queue?: Promise<unknown> };

function current(): LedgerState {
  if (!g.__ledger || g.__schema !== SCHEMA) {
    g.__ledger = seedState();
    g.__schema = SCHEMA;
  }
  return g.__ledger;
}

export async function getState(): Promise<LedgerState> {
  const s = current();
  return CHAIN ? chainView(s) : s;
}

// 한 번에 하나씩 처리 (체인 전송이 비동기라 순서를 보장하는 큐)
export function dispatch(action: Action): Promise<LedgerState> {
  const run = (g.__queue ?? Promise.resolve()).then(() => dispatchNow(action));
  g.__queue = run.catch(() => undefined);
  return run;
}

async function dispatchNow(action: Action): Promise<LedgerState> {
  if (action.type === "batch") {
    for (const a of action.actions) await dispatchNow(a);
    return getState();
  }
  if (action.type === "chain_mode") {
    if (!CHAIN) return getState();
    const tx = await chainSetMode(action.phase, action.settleMode === "TRANSFER" ? 1 : 0);
    const prev = current();
    const next = structuredClone(prev);
    pushLog(next, [
      {
        seq: 0,
        at: next.now,
        lane: "chain",
        text: `단계 ${action.phase} · ${action.settleMode === "TRANSFER" ? "실제 이체 (TRANSFER)" : "기록 (RECORD)"} 모드`,
        ix: "set_params",
        tx: tx ?? undefined,
      },
    ]);
    commit(prev, next);
    return getState();
  }
  const prev = current();
  const next = apply(prev, action);
  if (CHAIN) {
    const logs = action.type === "reset" ? await chainReset(next) : await chainSync(prev, next);
    pushLog(next, logs);
  }
  commit(prev, next);
  return getState();
}

function pushLog(s: LedgerState, logs: LogEntry[]) {
  let seq = s.log.length ? s.log[s.log.length - 1].seq : 0;
  for (const l of logs) s.log.push({ ...l, seq: ++seq });
}

function commit(prev: LedgerState, next: LedgerState) {
  // 초기화·시나리오 점프 뒤에도 다른 탭이 변화를 알아채도록 버전은 계속 올린다
  next.version = prev.version + 1;
  g.__ledger = next;
}
