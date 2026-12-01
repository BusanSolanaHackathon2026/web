import "server-only";
import { apply } from "@/lib/domain/engine";
import { seedState } from "@/lib/domain/seed";
import type { Action, LedgerState } from "@/lib/domain/types";

// mock 원장: 서버 메모리에 상태 하나. 여러 탭(화주/선사/게이트)이 같은 상태를 본다.
// dev 서버 핫리로드에도 유지되도록 globalThis에 둔다. 서버를 재시작하면 초기화된다.
// 상태 모양(types.ts)을 바꾸면 SCHEMA를 올린다. 핫리로드 중에도 옛 모양의 상태를 버리고 새로 시작한다.
const SCHEMA = 5;
const g = globalThis as unknown as { __ledger?: LedgerState; __schema?: number };

export function getState(): LedgerState {
  if (!g.__ledger || g.__schema !== SCHEMA) {
    g.__ledger = seedState();
    g.__schema = SCHEMA;
  }
  return g.__ledger;
}

export function dispatch(action: Action): LedgerState {
  // 한 번에 하나씩 처리 (JS 단일 스레드라 별도 락 불필요)
  const prev = getState();
  const next = apply(prev, action);
  // 초기화·시나리오 점프 뒤에도 다른 탭이 변화를 알아채도록 버전은 계속 올린다
  next.version = prev.version + 1;
  g.__ledger = next;
  return next;
}
