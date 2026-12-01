import type { InvoiceStatus } from "@/lib/domain/types";

// 결정 대기 항목(DECISIONS 12장)에 따라 바뀔 수 있는 표기를 한곳에 모은다.
// W-1 여신 주체가 정해지면 LENDER만 바꾸면 된다.
export const SERVICE = "[서비스명]";
export const LENDER = "여신기관"; // 후보: "증권사" (W-1 a)
export const ATTESTER = "증권사";

const KST = 9 * 3_600_000;

export const won = (n: number) => n.toLocaleString("ko-KR");
export const usdc = (n: number) => n.toLocaleString("en-US");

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
