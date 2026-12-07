import { DomainError } from "@/lib/domain/engine";
import type { Action } from "@/lib/domain/types";
import { dispatch } from "@/lib/server/store";

// 트랜잭션 전송 역할. mock 모드는 엔진에 바로 적용하고,
// 체인 모드(LEDGER=chain)는 역할별 키로 Solana 프로그램 instruction을 보낸다 (lib/server/chain.ts).
export async function POST(request: Request) {
  let action: Action;
  try {
    action = (await request.json()) as Action;
  } catch {
    return Response.json({ error: "잘못된 요청" }, { status: 400 });
  }
  try {
    return Response.json(await dispatch(action));
  } catch (e) {
    if (e instanceof DomainError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
