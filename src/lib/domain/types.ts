// 온체인 계정 구조를 프론트에서 그대로 흉내 낸 타입.
// 지금은 서버 메모리(mock)가 이 상태를 들고 있고, Anchor 프로그램이 준비되면
// 같은 모양을 인덱서/RPC에서 읽어 오도록 ledger 어댑터만 바꾼다.

export type Role = "shipper" | "carrier" | "gate" | "demo";

export type CollateralKind = "STABLE" | "SECURITY";

export interface Config {
  ltvBps: Record<CollateralKind, number>; // 인정비율 (여신기관이 설정)
  feeBps: number; // 선사 거래 수수료
  bufferBps: number; // 예약 여유분 기본값 (화주 규칙이 덮어씀)
  aprBps: number; // 후불 이자 연이율
  termDays: number; // 지급일 → 만기
  graceDays: number; // 연체 유예
}

export interface CollateralAttestation {
  id: string;
  kind: "SECURITY";
  label: string; // 한도 상품명 (여신기관 한도대출)
  attester: string; // 승인 기관 (여신기관)
  account: string; // 약정 번호
  value: number; // 승인 한도
  pledged: boolean; // 한도 유효 여부 (false = 정지)
  expiresAt: string;
}

export interface AutoRule {
  carriers: string[]; // 등록 선사 id
  items: string[]; // 허용 항목 코드
  perInvoiceCap: number; // 건당 상한
  bufferBps: number; // 예약 여유분
  overflow: "REQUEST" | "REJECT"; // 기준을 넘으면
}

export interface Shipper {
  id: string;
  name: string;
  bizNo: string; // 적하목록 수하인과 매칭하는 키
  walletStable: number; // 지갑의 원화 스테이블코인 (잠기지 않은 것, 1코인 = 1원)
  walletKrw: number; // 상환용 원화 토큰
  stableLocked: number; // StableLock (원)
  attestations: CollateralAttestation[];
  rule: AutoRule | null;
}

// 선사 요율표 (선사 시스템에 이미 있는 값을 연동했다고 가정)
export interface Tariff {
  thc: Record<ContainerSize, number>; // 컨테이너당 터미널 조작료
  doc: number; // 건당 서류 발급비
  whf: number; // 컨테이너당 화물입항료
  ccf: number; // 컨테이너당 청소비
  stgPerDay: number; // 컨테이너·일당 보관료
  detPerDay: number; // 컨테이너·일당 반납 지연료
}

export interface Carrier {
  id: string;
  name: string;
  received: number;
  feesPaid: number;
  tariff: Tariff;
  autoInvoice: boolean; // 예상 청구서 자동 발행
  leadDays: number; // 입항 며칠 전에 자동 청구
  freeDays: number; // 무료 보관 기간 (CY free time)
}

export type ContainerSize = "20" | "40";

export interface Container {
  no: string;
  size: ContainerSize;
}

// 선사 적하목록의 B/L 한 건 (선사 시스템 연동으로 들어옴)
export interface ManifestEntry {
  bl: string;
  blType: "SURRENDER" | "SWB" | "EBL";
  carrierId: string;
  consigneeName: string;
  consigneeBizNo: string; // 플랫폼 화주와 사업자번호로 매칭
  vessel: string;
  voyage: string;
  eta: string;
  cargo: string;
  containers: Container[];
}

export interface ChargeLine {
  code: string;
  desc: string;
  amount: number;
}

export type InvoiceStatus =
  | "PENDING_APPROVAL"
  | "RESERVED"
  | "DO_ISSUED"
  | "RELEASED"
  | "SETTLED"
  | "REPAID"
  | "OVERDUE"
  | "LIQUIDATED"
  | "REJECTED";

export interface Draw {
  amount: number;
  at: string;
}

export interface Invoice {
  id: string;
  kind: "MAIN" | "ADJ"; // MAIN = 입항 전 예상 청구, ADJ = 반출 뒤 추가 청구
  parentId: string | null; // ADJ가 붙은 원래 청구서
  reason: string | null; // ADJ 사유
  bl: string;
  blType: "SURRENDER" | "SWB" | "EBL";
  shipperId: string;
  carrierId: string;
  vessel: string;
  voyage: string;
  eta: string;
  containers: string[];
  lines: ChargeLine[];
  extraLines: ChargeLine[];
  status: InvoiceStatus;
  autoIssued: boolean; // 선사 시스템이 자동 발행
  autoApproved: boolean;
  reserved: number; // 남아 있는 예약액
  bufferBps: number;
  draws: Draw[]; // Loan.draws
  feeTotal: number;
  repaidAmount: number;
  interestPaid: number;
  doId: string | null;
  issuedAt: string;
  arrivedAt: string | null;
  releasedAt: string | null;
  settledAt: string | null;
  dueAt: string | null;
  repaidAt: string | null;
  releasedReserve: number; // 확정 때 한도로 돌려준 예약
  lateReturnDays: number | null; // 터미널이 통보한 빈 컨테이너 반납 지연 일수
}

export interface DeliveryOrder {
  id: string;
  invoiceId: string;
  bl: string;
  holderId: string;
  carrierId: string;
  containers: string[];
  issuedAt: string;
  status: "ISSUED" | "RELEASED";
  releasedAt: string | null;
  pdfHash: string;
}

export type LogLane = "wallet" | "prog" | "srv" | "oracle" | "idx" | "inst" | "chain";

export interface LogEntry {
  seq: number;
  at: string;
  lane: LogLane;
  text: string;
  ix?: string;
  tx?: string; // 체인 모드: 트랜잭션 서명 (Explorer 링크)
}

export interface LedgerState {
  version: number;
  now: string; // 데모 시계 (Config.demo_time_offset 역할)
  config: Config;
  shippers: Shipper[];
  carriers: Carrier[];
  manifest: ManifestEntry[];
  vesselArrivals: Record<string, string>; // 본선 → 입항 시각 (PORT-MIS)
  invoices: Invoice[];
  dos: DeliveryOrder[];
  lenderDisbursed: number;
  lenderRepaid: number;
  platformFees: number;
  log: LogEntry[];
  chain?: ChainInfo; // 체인 모드일 때만
}

export interface ChainInfo {
  cluster: string; // localnet | devnet
  programId: string;
  explorer: string; // tx 서명 뒤에 붙일 Explorer 쿼리 (?cluster=…)
  settleMode: "RECORD" | "TRANSFER";
  phase: number;
  pool?: { vault: number; lent: number; shares: number }; // 3단계 유동성 풀: 금고 잔액, 빌려준 원금, 지분 총량
  error?: string; // 마지막 동기화 문제
}

export interface CreditLine {
  limit: number;
  reserved: number;
  outstanding: number;
  available: number;
  stableValue: number; // 잠긴 원화 스테이블코인 × 인정비율
  securityValue: number;
  overdue: boolean;
}

// 화면/서버 간 액션 (온체인 instruction 이름과 맞춤)
export type Action =
  | { type: "lock_stable"; amount: number }
  | { type: "unlock_stable"; amount: number }
  | { type: "set_auto_rule"; rule: AutoRule }
  | { type: "issue_invoice"; carrierId: string; bl: string; lines?: ChargeLine[] } // 수동 발행 (자동 청구가 꺼진 선사용)
  | { type: "set_auto_invoice"; carrierId: string; enabled: boolean; leadDays: number }
  | { type: "approve_invoice"; invoiceId: string }
  | { type: "reject_invoice"; invoiceId: string }
  | { type: "attest_arrival"; vessel: string }
  | { type: "mark_released"; doId: string }
  | { type: "finalize_invoice"; invoiceId: string; extraLines: ChargeLine[] }
  | { type: "add_charge"; invoiceId: string; lines: ChargeLine[]; reason: string }
  | { type: "repay"; invoiceId: string }
  // 외부 시스템 이벤트 (데모 컨트롤. 운영에서는 각 기관 시스템이 서명해 보냄)
  | { type: "manifest_add"; entry: ManifestEntry } // 선사 시스템
  | { type: "manifest_eta"; bl: string; eta: string } // 선사 시스템
  | { type: "attest_value"; attestationId: string; value: number } // 여신기관 한도 변경
  | { type: "attest_pledge"; attestationId: string; pledged: boolean } // 여신기관 한도 정지·재개
  | { type: "container_late"; invoiceId: string; days: number } // 터미널
  | { type: "batch"; actions: Action[] } // 시나리오 점프
  | { type: "chain_mode"; phase: number; settleMode: "RECORD" | "TRANSFER" } // 체인 모드 전용 (단계·정산 모드)
  | { type: "advance_time"; hours: number }
  | { type: "set_time"; at: string }
  | { type: "reset" };
