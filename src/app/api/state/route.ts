import { connection } from "next/server";
import { getState } from "@/lib/server/store";

// 인덱서 역할: 현재 원장 상태를 돌려준다.
// 메모리 상태라 빌드 때 미리 렌더링되면 안 되므로 요청 시점까지 기다린다.
export async function GET() {
  await connection();
  return Response.json(await getState());
}
