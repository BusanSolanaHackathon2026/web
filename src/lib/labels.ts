import type { InvoiceStatus } from "@/lib/domain/types";

// 화면 곳곳에 쓰는 서비스 표기를 한곳에 모은다.
export const SERVICE = "D&D Pass";
export const TAGLINE = "입항하는 순간, 바로 반출.";
export const LENDER = "여신기관"; // 한도 제공 · 지급 실행

const KST = 9 * 3_600_000;

export const won = (n: number) => n.toLocaleString("ko-KR");
// 원화 스테이블코인은 아직 발행된 것이 없어 이름·티커가 없다. 가짜 티커를 만들지 않고 이름만 쓴다.
// 발행사·티커가 정해지면 여기만 바꾼다. 1코인 = 1원이라 수량은 원으로 표기한다.
export const STABLE = "원화 스테이블코인";

export function kst(iso: string | null | undefined, withTime = true) {
  if (!iso) return "—";
  const d = new Date(Date.parse(iso) + KST);
  const md = `${d.getUTCMonth() + 1}/${String(d.getUTCDate()).padStart(2, "0")}`;
  if (!withTime) return md;
  return `${md} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

export const STATUS: Record<InvoiceStatus, [string, string]> = {
  PENDING_APPROVAL: ["승인 대기", "b-warn"],
  RESERVED: ["입항 대기", "b-info"],
  DO_ISSUED: ["D/O 발급", "b-chain"],
  RELEASED: ["반출 완료", "b-chain"],
  SETTLED: ["상환 예정", "b-acc"],
  REPAID: ["상환 완료", "b-ok"],
  OVERDUE: ["연체", "b-crit"],
  LIQUIDATED: ["청산", "b-crit"],
  REJECTED: ["거절", "b-gray"],
};
