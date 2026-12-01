import { DomainError } from "@/lib/domain/engine";
import type { Action } from "@/lib/domain/types";
import { dispatch } from "@/lib/server/store";

// 트랜잭션 전송 역할. 지금은 mock 엔진에 바로 적용하고,
// 프로그램이 나오면 여기서(또는 브라우저 지갑에서) 실제 instruction을 보낸다.
export async function POST(request: Request) {
  let action: Action;
  try {
    action = (await request.json()) as Action;
  } catch {
    return Response.json({ error: "잘못된 요청" }, { status: 400 });
  }
  try {
    return Response.json(dispatch(action));
  } catch (e) {
    if (e instanceof DomainError) return Response.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
