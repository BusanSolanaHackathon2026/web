import type { Action, AutoRule, LedgerState, Tariff } from "./types";

// 샘플 금액이 prototype과 같게 나오는 요율 (40ft 2대: THC 380,000 + DOC 50,000 + WHF 16,000 + CCF 60,000 = 506,000,
// 12/03 입항 → 12/09 반출 = 6일 - 무료 3일 = 유료 3일 × 2대 × 8,000 = 48,000)
const TARIFF: Tariff = { thc: { "20": 120_000, "40": 190_000 }, doc: 50_000, whf: 8_000, ccf: 30_000, stgPerDay: 8_000, detPerDay: 10_000 };

// 데모 시작 상태 (prototype.html 샘플과 같은 숫자).
// 수익증권 질권은 이미 설정된 상태로 시작한다 (scripts/seed 역할).
export function seedState(): LedgerState {
  return {
    version: 1,
    now: "2026-11-26T00:00:00.000Z", // 11/26 09:00 KST
    config: {
      ltvBps: { STABLE: 8000, SECURITY: 6000 }, // USDC는 환율 변동을 감안해 낮게
      feeBps: 50,
      bufferBps: 12000,
      aprBps: 1200,
      termDays: 10,
      graceDays: 3,
      usdcKrw: 1_500, // 37,500 USDC × 1,500 × 80% = 45,000,000원 (prototype 샘플과 같은 한도)
    },
    shippers: [
      {
        id: "hanbit",
        name: "(주)한빛정밀",
        bizNo: "214-86-37521",
        walletStable: 60_000, // USDC
        walletKrw: 5_000_000,
        stableLocked: 0,
        attestations: [
          {
            id: "att-1",
            kind: "SECURITY",
            label: "부동산 수익증권",
            attester: "증권사",
            account: "****-12-3381",
            value: 100_000_000,
            pledged: true,
            expiresAt: "2027-11-25T15:00:00.000Z",
          },
        ],
        rule: null,
      },
    ],
    carriers: [
      { id: "haeun", name: "해운라인", received: 0, feesPaid: 0, tariff: TARIFF, autoInvoice: true, leadDays: 5, freeDays: 3 },
      { id: "dongnam", name: "동남해운", received: 0, feesPaid: 0, tariff: TARIFF, autoInvoice: true, leadDays: 5, freeDays: 3 },
    ],
    // 선사 시스템에서 연동된 적하목록. 가입 화주의 B/L만 자동 청구 대상
    manifest: [
      {
        bl: "HNLU2611E0042",
        blType: "SURRENDER",
        carrierId: "haeun",
        consigneeName: "(주)한빛정밀",
        consigneeBizNo: "214-86-37521",
        vessel: "HAEUN PIONEER",
        voyage: "2611E",
        eta: "2026-12-02T21:00:00.000Z", // 12/03 06:00 KST
        cargo: "CNC 가공기 부품",
        containers: [
          { no: "HNLU4021187", size: "40" },
          { no: "HNLU4021192", size: "40" },
        ],
      },
      {
        bl: "HNLU2611E0043",
        blType: "SWB",
        carrierId: "haeun",
        consigneeName: "(주)동성식품",
        consigneeBizNo: "607-81-20994",
        vessel: "HAEUN PIONEER",
        voyage: "2611E",
        eta: "2026-12-02T21:00:00.000Z",
        cargo: "냉동 수산물",
        containers: [{ no: "HNLU5530014", size: "20" }],
      },
      {
        bl: "HNLU2611E0051",
        blType: "EBL",
        carrierId: "haeun",
        consigneeName: "대양전자(주)",
        consigneeBizNo: "120-81-55302",
        vessel: "HAEUN PIONEER",
        voyage: "2611E",
        eta: "2026-12-02T21:00:00.000Z",
        cargo: "전자부품",
        containers: [
          { no: "HNLU6610231", size: "40" },
          { no: "HNLU6610247", size: "40" },
          { no: "HNLU6610252", size: "20" },
        ],
      },
    ],
    vesselArrivals: {},
    invoices: [],
    dos: [],
    lenderDisbursed: 0,
    lenderRepaid: 0,
    platformFees: 0,
    log: [
      {
        seq: 1,
        at: "2026-11-26T00:00:00.000Z",
        lane: "inst",
        text: "증권사가 수익증권 평가액·질권 증명 서명 (초기화 스크립트)",
        ix: "attest_collateral",
      },
    ],
  };
}

export const CHARGE_ITEMS: { code: string; desc: string }[] = [
  { code: "THC", desc: "터미널 조작료" },
  { code: "DOC", desc: "서류 발급비" },
  { code: "WHF", desc: "화물입항료" },
  { code: "CCF", desc: "청소비" },
  { code: "STG", desc: "보관료" },
  { code: "DET", desc: "반납 지연료" },
  { code: "CFS", desc: "CFS 작업료" },
];

// 데모 컨트롤의 시계 프리셋
export const TIME_PRESETS: { label: string; at: string }[] = [
  { label: "11/26 09:00 · 담보·규칙", at: "2026-11-26T00:00:00.000Z" },
  { label: "11/28 14:02 · 선사 자동 청구", at: "2026-11-28T05:02:00.000Z" },
  { label: "12/03 06:12 · 입항", at: "2026-12-02T21:12:00.000Z" },
  { label: "12/09 09:40 · 반출", at: "2026-12-09T00:40:00.000Z" },
  { label: "12/09 15:00 · 확정", at: "2026-12-09T06:00:00.000Z" },
  { label: "12/11 10:00 · 반납 지연", at: "2026-12-11T01:00:00.000Z" },
  { label: "12/13 10:00 · 만기", at: "2026-12-13T01:00:00.000Z" },
  { label: "12/17 10:00 · 연체", at: "2026-12-17T01:00:00.000Z" },
];

export const DEFAULT_RULE: AutoRule = {
  carriers: ["haeun", "dongnam"],
  items: ["THC", "DOC", "WHF", "CCF", "STG", "DET"],
  perInvoiceCap: 3_000_000,
  bufferBps: 12_000,
  overflow: "REQUEST",
};

// 적하목록 추가 폼의 수하인 후보 (가입 1곳 + 미가입 2곳)
export const CONSIGNEES = [
  { name: "(주)한빛정밀", bizNo: "214-86-37521" },
  { name: "(주)동성식품", bizNo: "607-81-20994" },
  { name: "대양전자(주)", bizNo: "120-81-55302" },
];

// 시나리오 점프: 발표 중 원하는 장면으로 바로 이동 (처음부터 순서대로 다시 실행)
const S0: Action[] = [{ type: "reset" }];
const S1: Action[] = [...S0, { type: "lock_stable", amount: 37_500 }, { type: "set_auto_rule", rule: DEFAULT_RULE }];
const S2: Action[] = [...S1, { type: "set_time", at: "2026-11-28T05:02:00.000Z" }];
const S3: Action[] = [...S2, { type: "set_time", at: "2026-12-02T21:12:00.000Z" }, { type: "attest_arrival", vessel: "HAEUN PIONEER" }];
const S4: Action[] = [...S3, { type: "set_time", at: "2026-12-09T00:40:00.000Z" }, { type: "mark_released", doId: "DO-2612-00042" }];
const S5: Action[] = [
  ...S4,
  { type: "set_time", at: "2026-12-09T06:00:00.000Z" },
  { type: "finalize_invoice", invoiceId: "HNLU2611E0042", extraLines: [{ code: "STG", desc: "보관료 3일", amount: 48_000 }] },
];
const S6: Action[] = [...S5, { type: "set_time", at: "2026-12-13T01:00:00.000Z" }];
const S7: Action[] = [...S5, { type: "set_time", at: "2026-12-17T01:00:00.000Z" }];

export const SCENARIOS: { label: string; desc: string; actions: Action[] }[] = [
  { label: "처음", desc: "질권 증명만 있는 상태", actions: S0 },
  { label: "설정 완료", desc: "스테이블코인 잠금 + 규칙", actions: S1 },
  { label: "청구 직후", desc: "11/28 자동 청구·예약", actions: S2 },
  { label: "입항 직후", desc: "12/03 지급 + D/O", actions: S3 },
  { label: "반출 직후", desc: "12/09 게이트 반출", actions: S4 },
  { label: "확정 직후", desc: "보관료 포함 확정", actions: S5 },
  { label: "만기일", desc: "12/13 상환 전", actions: S6 },
  { label: "연체", desc: "12/17 상환 안 함", actions: S7 },
];
