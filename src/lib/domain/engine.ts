// 온체인 프로그램 규칙의 TypeScript 사본 (mock).
// instruction 하나 = apply()의 case 하나. 조건이 안 맞으면 DomainError를 던지고 상태는 그대로다
// (트랜잭션 실패와 같은 의미). Anchor 프로그램이 나오면 이 파일은 테스트 기대값으로 쓴다.

import { seedState } from "./seed";
import type {
  Action,
  Carrier,
  ChargeLine,
  Container,
  CreditLine,
  Invoice,
  LedgerState,
  LogEntry,
  ManifestEntry,
  Shipper,
} from "./types";

export class DomainError extends Error {}

const DAY = 86_400_000;
const KST = 9 * 3_600_000;

export const sum = (lines: ChargeLine[]) => lines.reduce((a, l) => a + l.amount, 0);
const bps = (v: number, b: number) => Math.floor((v * b) / 10_000);

export function invoiceEstimate(inv: Invoice) {
  return sum(inv.lines);
}
export function invoiceTotal(inv: Invoice) {
  return sum(inv.lines) + sum(inv.extraLines);
}
export function principal(inv: Invoice) {
  return inv.draws.reduce((a, d) => a + d.amount, 0);
}

// KST 달력 기준 일수 차이 (일할 이자 계산용)
function kstDays(from: string, to: string) {
  const a = Math.floor((Date.parse(from) + KST) / DAY);
  const b = Math.floor((Date.parse(to) + KST) / DAY);
  return Math.max(0, b - a);
}

// draw별 일할 합산 (명세 D-10)
export function interestAt(state: LedgerState, inv: Invoice, at = state.now) {
  const raw = inv.draws.reduce(
    (a, d) => a + (d.amount * state.config.aprBps * kstDays(d.at, at)) / 10_000 / 365,
    0,
  );
  return Math.round(raw);
}

const isOpenLoan = (inv: Invoice) =>
  ["DO_ISSUED", "RELEASED", "SETTLED", "OVERDUE"].includes(inv.status);

export const usdcToKrw = (state: LedgerState, usdc: number) => Math.round(usdc * state.config.usdcKrw);

export function creditLine(state: LedgerState, shipperId: string): CreditLine {
  const s = getShipper(state, shipperId);
  const securityValue = s.attestations
    .filter((a) => a.pledged && Date.parse(a.expiresAt) > Date.parse(state.now))
    .reduce((a, x) => a + bps(x.value, state.config.ltvBps.SECURITY), 0);
  const stableKrw = usdcToKrw(state, s.stableLocked);
  const stableValue = bps(stableKrw, state.config.ltvBps.STABLE);
  const mine = state.invoices.filter((i) => i.shipperId === shipperId);
  const reserved = mine.reduce((a, i) => a + i.reserved, 0);
  const outstanding = mine.filter(isOpenLoan).reduce((a, i) => a + principal(i), 0);
  const limit = securityValue + stableValue;
  return {
    limit,
    reserved,
    outstanding,
    available: limit - reserved - outstanding,
    stableKrw,
    stableValue,
    securityValue,
    overdue: mine.some((i) => i.status === "OVERDUE"),
  };
}

export function getShipper(state: LedgerState, id: string): Shipper {
  const s = state.shippers.find((x) => x.id === id);
  if (!s) throw new DomainError("등록되지 않은 화주");
  return s;
}
function getInvoice(state: LedgerState, id: string) {
  const inv = state.invoices.find((x) => x.id === id);
  if (!inv) throw new DomainError("청구서를 찾을 수 없음");
  return inv;
}
function getCarrier(state: LedgerState, id: string) {
  const c = state.carriers.find((x) => x.id === id);
  if (!c) throw new DomainError("등록되지 않은 선사");
  return c;
}

// 데모용 가짜 해시. 실제로는 D/O PDF의 sha256
function fakeHash(input: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return "0x" + (h >>> 0).toString(16).padStart(8, "0") + "…";
}

const fmt = (n: number) => n.toLocaleString("ko-KR");
const fmtU = (n: number) => `${n.toLocaleString("en-US")} USDC`;

// 요율표로 예상 청구 항목 계산 (선사 시스템이 하던 계산)
export function tariffLines(c: Carrier, containers: Container[]): ChargeLine[] {
  const n = containers.length;
  const n40 = containers.filter((x) => x.size === "40").length;
  const n20 = n - n40;
  const thc = n40 * c.tariff.thc["40"] + n20 * c.tariff.thc["20"];
  const label = [n40 ? `40ft × ${n40}` : "", n20 ? `20ft × ${n20}` : ""].filter(Boolean).join(", ");
  return [
    { code: "THC", desc: `터미널 조작료 ${label}`, amount: thc },
    { code: "DOC", desc: "서류 발급비", amount: c.tariff.doc },
    { code: "WHF", desc: "화물입항료", amount: n * c.tariff.whf },
    { code: "CCF", desc: "컨테이너 청소비", amount: n * c.tariff.ccf },
  ];
}

export function storageLine(c: Carrier, containerCount: number, days: number): ChargeLine {
  return { code: "STG", desc: `보관료 ${days}일`, amount: containerCount * days * c.tariff.stgPerDay };
}

export function detentionLine(c: Carrier, containerCount: number, days: number): ChargeLine {
  return { code: "DET", desc: `컨테이너 반납 지연료 ${days}일`, amount: containerCount * days * c.tariff.detPerDay };
}

// 유료 보관일 = (반출일 - 입항일) - 무료 보관 기간. 반출 전이면 지금 시각 기준
export function storageDays(state: LedgerState, inv: Invoice) {
  const c = getCarrier(state, inv.carrierId);
  if (!inv.arrivedAt) return { elapsed: 0, free: c.freeDays, charged: 0 };
  const elapsed = kstDays(inv.arrivedAt, inv.releasedAt ?? state.now);
  return { elapsed, free: c.freeDays, charged: Math.max(0, elapsed - c.freeDays) };
}

// 반출 시점에 시스템이 미리 계산해 두는 최종 추가 비용 (선사는 확인만)
export function suggestedFinalLines(state: LedgerState, inv: Invoice): ChargeLine[] {
  const c = getCarrier(state, inv.carrierId);
  const d = storageDays(state, inv).charged;
  return d > 0 ? [storageLine(c, inv.containers.length, d)] : [];
}

export const adjustmentsOf = (state: LedgerState, inv: Invoice) =>
  state.invoices.filter((i) => i.kind === "ADJ" && i.parentId === inv.id);

// 적하목록 수하인 ↔ 플랫폼 화주 (사업자번호)
export function matchShipper(state: LedgerState, m: ManifestEntry) {
  return state.shippers.find((s) => s.bizNo === m.consigneeBizNo);
}

export function autoIssueAt(c: Carrier, m: ManifestEntry) {
  return new Date(Date.parse(m.eta) - c.leadDays * DAY).toISOString();
}

// 자동승인 규칙 검사. 통과 못 하면 이유를 돌려준다.
export function ruleCheck(state: LedgerState, s: Shipper, carrierId: string, lines: ChargeLine[]) {
  const cl = creditLine(state, s.id);
  if (cl.overdue) return { ok: false, reason: "연체 중이라 자동 승인이 멈춤" };
  const r = s.rule;
  if (!r) return { ok: false, reason: "자동승인 규칙 없음" };
  if (!r.carriers.includes(carrierId)) return { ok: false, reason: "등록되지 않은 선사" };
  const bad = lines.find((l) => !r.items.includes(l.code));
  if (bad) return { ok: false, reason: `허용되지 않은 항목 ${bad.code}` };
  const total = sum(lines);
  if (total > r.perInvoiceCap) return { ok: false, reason: `건당 상한 ${fmt(r.perInvoiceCap)}원 초과` };
  const need = bps(total, r.bufferBps);
  if (need > cl.available) return { ok: false, reason: "가용 한도 부족" };
  return { ok: true, reason: "" };
}

export function apply(prev: LedgerState, action: Action): LedgerState {
  if (action.type === "reset") return seedState();
  if (action.type === "batch") return action.actions.reduce((st, a) => apply(st, a), prev);

  const state: LedgerState = structuredClone(prev);
  const now = state.now;
  let seq = state.log.length ? state.log[state.log.length - 1].seq : 0;
  const log = (lane: LogEntry["lane"], text: string, ix?: string) =>
    state.log.push({ seq: ++seq, at: now, lane, text, ix });

  switch (action.type) {
    case "lock_stable": {
      const s = state.shippers[0];
      if (action.amount <= 0) throw new DomainError("잠글 수량을 입력하세요");
      if (action.amount > s.walletStable) throw new DomainError("지갑 잔액보다 많이 잠글 수 없음");
      const before = creditLine(state, s.id).limit;
      s.walletStable -= action.amount;
      s.stableLocked += action.amount;
      const after = creditLine(state, s.id).limit;
      log("wallet", `화주가 ${fmtU(action.amount)} 잠금 서명`, "lock_stable");
      log("prog", `락업 계정에 보관 · 환율 ${fmt(state.config.usdcKrw)}원 환산 · 한도 ${fmt(before)} → ${fmt(after)}`);
      break;
    }
    case "unlock_stable": {
      const s = state.shippers[0];
      if (action.amount <= 0 || action.amount > s.stableLocked) throw new DomainError("해제 수량 오류");
      const cl = creditLine(state, s.id);
      if (cl.overdue) throw new DomainError("연체 중에는 해제할 수 없음");
      const newLimit = cl.limit - bps(usdcToKrw(state, action.amount), state.config.ltvBps.STABLE);
      if (newLimit < cl.reserved + cl.outstanding)
        throw new DomainError("해제하면 한도가 예약·대출 잔액보다 작아짐");
      s.stableLocked -= action.amount;
      s.walletStable += action.amount;
      log("wallet", `화주가 ${fmtU(action.amount)} 해제 서명`, "unlock_stable");
      log("prog", `조건 확인 후 화주 지갑으로 반환 · 한도 ${fmt(cl.limit)} → ${fmt(newLimit)}`);
      break;
    }
    case "set_auto_rule": {
      const s = state.shippers[0];
      s.rule = action.rule;
      log("wallet", "화주가 자동승인 규칙 저장 서명", "set_auto_rule");
      log(
        "prog",
        `규칙 저장 · 선사 ${action.rule.carriers.length}곳 · 항목 ${action.rule.items.length}개 · 건당 ${fmt(action.rule.perInvoiceCap)} · 여유분 ${action.rule.bufferBps / 100}%`,
      );
      break;
    }
    case "issue_invoice": {
      // 수동 발행: 자동 청구를 꺼 둔 선사가 적하목록의 B/L을 직접 청구
      const m = state.manifest.find((x) => x.bl === action.bl && x.carrierId === action.carrierId);
      if (!m) throw new DomainError("적하목록에 없는 B/L");
      issueFromManifest(state, m, false, log, action.lines);
      break;
    }
    case "set_auto_invoice": {
      const c = getCarrier(state, action.carrierId);
      c.autoInvoice = action.enabled;
      c.leadDays = Math.max(1, Math.min(14, action.leadDays));
      log("wallet", `${c.name}가 예상 청구 자동 발행 ${action.enabled ? `켬 (입항 ${c.leadDays}일 전)` : "끔"}`);
      break;
    }
    case "approve_invoice": {
      const inv = getInvoice(state, action.invoiceId);
      if (inv.status !== "PENDING_APPROVAL") throw new DomainError("승인 대기 상태가 아님");
      if (inv.kind === "ADJ") {
        if (invoiceEstimate(inv) > creditLine(state, inv.shipperId).available) throw new DomainError("가용 한도 부족");
        log("wallet", `화주 결재권자가 추가 청구 ${inv.id} 승인 서명`, "approve_invoice");
        payAdjustment(state, inv, log);
        break;
      }
      const need = bps(invoiceEstimate(inv), inv.bufferBps);
      if (need > creditLine(state, inv.shipperId).available) throw new DomainError("가용 한도 부족");
      inv.status = "RESERVED";
      inv.reserved = need;
      log("wallet", `화주 결재권자가 ${inv.bl} 승인 서명`, "approve_invoice");
      log("prog", `예약 ${fmt(need)} · 입항 대기`);
      break;
    }
    case "reject_invoice": {
      const inv = getInvoice(state, action.invoiceId);
      if (inv.status !== "PENDING_APPROVAL") throw new DomainError("승인 대기 상태가 아님");
      inv.status = "REJECTED";
      log("wallet", `화주가 ${inv.bl} 거절`, "reject_invoice");
      break;
    }
    case "attest_arrival": {
      const targets = state.invoices.filter((i) => i.kind === "MAIN" && i.vessel === action.vessel && i.status === "RESERVED");
      if (!state.vesselArrivals[action.vessel]) state.vesselArrivals[action.vessel] = now;
      log("oracle", `PORT-MIS로 ${action.vessel} 입항 확인`);
      log("oracle", "입항 증명 + 지급·D/O 발급을 한 트랜잭션으로 전송", "attest_arrival + pay_and_issue_do");
      if (!targets.length) {
        log("prog", "예약된 청구서 없음 · 지급할 것 없음");
        break;
      }
      for (const inv of targets) {
        const carrier = getCarrier(state, inv.carrierId);
        const amount = invoiceEstimate(inv);
        const fee = bps(amount, state.config.feeBps);
        inv.reserved -= amount;
        inv.draws.push({ amount, at: now });
        inv.feeTotal += fee;
        inv.arrivedAt = now;
        inv.dueAt = dueFrom(state, now);
        carrier.received += amount - fee;
        carrier.feesPaid += fee;
        state.platformFees += fee;
        state.lenderDisbursed += amount;
        const doId = `DO-2612-${String(state.dos.length + 42).padStart(5, "0")}`;
        state.dos.push({
          id: doId,
          invoiceId: inv.id,
          bl: inv.bl,
          holderId: inv.shipperId,
          carrierId: inv.carrierId,
          containers: inv.containers,
          issuedAt: now,
          status: "ISSUED",
          releasedAt: null,
          pdfHash: fakeHash(doId + inv.bl),
        });
        inv.doId = doId;
        inv.status = "DO_ISSUED";
        log("prog", `여신 → ${carrier.name} ${fmt(amount - fee)} · 수수료 ${fmt(fee)}`);
        log("prog", `대출 ${fmt(amount)} 생성 (만기 ${kstDate(inv.dueAt)}) · D/O ${doId} → 화주`);
      }
      log("srv", "D/O PDF 생성 · 해시 일치 확인");
      break;
    }
    case "mark_released": {
      const d = state.dos.find((x) => x.id === action.doId.trim());
      if (!d) throw new DomainError("존재하지 않는 D/O");
      if (d.status === "RELEASED") throw new DomainError("이미 반출된 D/O");
      const inv = getInvoice(state, d.invoiceId);
      d.status = "RELEASED";
      d.releasedAt = now;
      inv.releasedAt = now;
      if (inv.status === "DO_ISSUED") inv.status = "RELEASED";
      log("srv", "D/O 상태·컨테이너 확인 후 게이트 키로 서명", "mark_released");
      log("prog", `${d.id} 사용 처리 · 반출 완료`);
      break;
    }
    case "finalize_invoice": {
      const inv = getInvoice(state, action.invoiceId);
      if (inv.status !== "RELEASED") throw new DomainError("반출 완료 후에 확정할 수 있음");
      const carrier = getCarrier(state, inv.carrierId);
      const extra = sum(action.extraLines);
      const cl = creditLine(state, inv.shipperId);
      if (extra > inv.reserved + cl.available) throw new DomainError("추가 비용이 남은 예약과 가용 한도를 넘음");
      log("wallet", `${carrier.name}가 최종 금액 확정 서명`, "finalize_invoice");
      if (extra > 0) {
        const fee = bps(extra, state.config.feeBps);
        inv.extraLines = action.extraLines;
        inv.draws.push({ amount: extra, at: now });
        inv.feeTotal += fee;
        carrier.received += extra - fee;
        carrier.feesPaid += fee;
        state.platformFees += fee;
        state.lenderDisbursed += extra;
        log("prog", `여신 → ${carrier.name} ${fmt(extra - fee)} · 수수료 ${fmt(fee)}`);
      }
      const back = Math.max(0, inv.reserved - extra);
      inv.releasedReserve = back;
      inv.reserved = 0;
      inv.status = "SETTLED";
      inv.settledAt = now;
      log("prog", `대출 ${fmt(principal(inv))} 확정 · 남은 예약 ${fmt(back)} 해제`);
      break;
    }
    case "add_charge": {
      // 반출 뒤 생긴 비용 (컨테이너 반납 지연료, 사후 작업비). 별도 청구 건으로 화주 규칙을 다시 탄다.
      const parent = getInvoice(state, action.invoiceId);
      if (parent.kind !== "MAIN" || !parent.releasedAt) throw new DomainError("반출이 끝난 청구서에만 추가 청구할 수 있음");
      const lines = action.lines.filter((l) => l.amount > 0);
      if (!lines.length) throw new DomainError("추가 청구 금액이 0원");
      if (!action.reason.trim()) throw new DomainError("추가 청구 사유를 적어 주세요");
      const carrier = getCarrier(state, parent.carrierId);
      const s = getShipper(state, parent.shipperId);
      const n = adjustmentsOf(state, parent).length + 1;
      const adj: Invoice = {
        ...structuredClone(parent),
        id: `${parent.bl}-A${n}`,
        kind: "ADJ",
        parentId: parent.id,
        reason: action.reason.trim(),
        lines,
        extraLines: [],
        status: "PENDING_APPROVAL",
        autoIssued: false,
        autoApproved: false,
        reserved: 0,
        draws: [],
        feeTotal: 0,
        repaidAmount: 0,
        interestPaid: 0,
        doId: null,
        issuedAt: now,
        arrivedAt: null,
        releasedAt: null,
        settledAt: null,
        dueAt: null,
        repaidAt: null,
        releasedReserve: 0,
        lateReturnDays: null,
      };
      state.invoices.push(adj);
      log("wallet", `${carrier.name}가 추가 청구 ${adj.id} · ${fmt(sum(lines))}원 서명 (${adj.reason})`, "add_charge");
      const check = ruleCheck(state, s, carrier.id, lines);
      // 추가 청구는 예약 없이 바로 지급하므로 여유분 대신 금액 그대로 한도를 본다
      const fits = sum(lines) <= creditLine(state, s.id).available;
      if (check.ok || (check.reason === "가용 한도 부족" && fits)) {
        adj.autoApproved = true;
        log("prog", "화주 규칙 통과 → 즉시 지급");
        payAdjustment(state, adj, log);
      } else {
        log("prog", `규칙 불통과(${check.reason}) → 화주 승인 대기`);
      }
      log("idx", "화주에게 알림 · 화면 갱신");
      break;
    }
    case "repay": {
      const inv = getInvoice(state, action.invoiceId);
      if (!["SETTLED", "OVERDUE"].includes(inv.status)) throw new DomainError("금액 확정 후에 상환할 수 있음");
      const s = getShipper(state, inv.shipperId);
      const p = principal(inv);
      const interest = interestAt(state, inv);
      if (s.walletKrw < p + interest) throw new DomainError("지갑의 원화 토큰이 부족함");
      s.walletKrw -= p + interest;
      inv.repaidAmount = p + interest;
      inv.interestPaid = interest;
      inv.status = "REPAID";
      inv.repaidAt = now;
      state.lenderRepaid += p + interest;
      log("wallet", `화주가 ${fmt(p + interest)} 상환 서명`, "repay");
      log("prog", `화주 → 여신 ${fmt(p + interest)} (원금 ${fmt(p)} + 이자 ${fmt(interest)}) · 대출 종료`);
      break;
    }
    case "manifest_add": {
      const e = action.entry;
      if (!e.bl.trim() || state.manifest.some((m) => m.bl === e.bl)) throw new DomainError("B/L 번호가 비었거나 이미 있음");
      if (!e.containers.length) throw new DomainError("컨테이너가 없음");
      const c = getCarrier(state, e.carrierId);
      state.manifest.push(e);
      const s = matchShipper(state, e);
      log("srv", `${c.name} 시스템: 적하목록 수신 ${e.bl} · ${e.consigneeName} · ${e.containers.length}대 · 입항 예정 ${kstDate(e.eta)}`);
      log("srv", s ? `수하인 사업자번호 일치 → 가입 화주 ${s.name}` : "수하인 미가입 → 기존 방식 (자동 청구 대상 아님)");
      break;
    }
    case "manifest_eta": {
      const m = state.manifest.find((x) => x.bl === action.bl);
      if (!m) throw new DomainError("적하목록에 없는 B/L");
      const before = m.eta;
      m.eta = action.eta;
      const inv = state.invoices.find((i) => i.kind === "MAIN" && i.bl === m.bl && !i.arrivedAt);
      if (inv) inv.eta = action.eta;
      log("srv", `선사 시스템: ${m.bl} 입항 예정 변경 ${kstDate(before)} → ${kstDate(action.eta)}`);
      break;
    }
    case "attest_value":
    case "attest_pledge": {
      const s = state.shippers.find((x) => x.attestations.some((a) => a.id === action.attestationId));
      const a = s?.attestations.find((x) => x.id === action.attestationId);
      if (!s || !a) throw new DomainError("담보 증명을 찾을 수 없음");
      const before = creditLine(state, s.id);
      if (action.type === "attest_value") {
        if (action.value < 0) throw new DomainError("평가액 오류");
        a.value = action.value;
        log("inst", `${a.attester}: ${a.label} 평가액 갱신 ${fmt(action.value)} 서명`, "attest_collateral");
      } else {
        a.pledged = action.pledged;
        log("inst", `${a.attester}: ${a.label} 질권 ${action.pledged ? "설정" : "해지"} 증명 서명`, "attest_collateral");
      }
      const after = creditLine(state, s.id);
      log("prog", `한도 ${fmt(before.limit)} → ${fmt(after.limit)}${after.available < 0 ? " · 가용 한도 부족 → 새 청구서 자동 승인 멈춤" : ""}`);
      break;
    }
    case "set_fx": {
      if (!(action.usdcKrw > 0)) throw new DomainError("환율 오류");
      const s = state.shippers[0];
      const before = creditLine(state, s.id);
      state.config.usdcKrw = Math.round(action.usdcKrw);
      const after = creditLine(state, s.id);
      log("oracle", `환율 오라클: 1 USDC = ${fmt(state.config.usdcKrw)}원 서명`, "update_fx");
      if (s.stableLocked)
        log("prog", `USDC 담보 재평가 · 한도 ${fmt(before.limit)} → ${fmt(after.limit)}${after.available < 0 ? " · 가용 한도 부족 → 새 청구서 자동 승인 멈춤" : ""}`);
      break;
    }
    case "container_late": {
      const inv = getInvoice(state, action.invoiceId);
      if (inv.kind !== "MAIN" || !inv.releasedAt) throw new DomainError("반출된 청구서에만 통보할 수 있음");
      inv.lateReturnDays = Math.max(1, action.days);
      log("srv", `터미널: ${inv.bl} 빈 컨테이너 ${inv.containers.length}대 반납 ${inv.lateReturnDays}일 지연 통보 → 선사에 알림`);
      break;
    }
    case "advance_time":
    case "set_time": {
      const at =
        action.type === "set_time" ? Date.parse(action.at) : Date.parse(now) + action.hours * 3_600_000;
      if (Number.isNaN(at)) throw new DomainError("시간 형식 오류");
      state.now = new Date(at).toISOString();
      break;
    }
  }

  // 선사 시스템 연동: 입항 N일 전이 되면 가입 화주 B/L의 예상 청구서를 자동 발행
  for (const m of state.manifest) {
    const c = state.carriers.find((x) => x.id === m.carrierId);
    if (!c?.autoInvoice || !matchShipper(state, m)) continue;
    if (state.invoices.some((i) => i.kind === "MAIN" && i.bl === m.bl)) continue;
    if (Date.parse(state.now) < Date.parse(autoIssueAt(c, m))) continue;
    issueFromManifest(state, m, true, (lane, text, ix) =>
      state.log.push({ seq: ++seq, at: state.now, lane, text, ix }),
    );
  }

  // 시계가 움직였거나 상태가 바뀐 뒤 연체 감지 (프로그램은 instruction마다 시계를 보고 판단)
  for (const inv of state.invoices) {
    if (
      inv.dueAt &&
      ["DO_ISSUED", "RELEASED", "SETTLED"].includes(inv.status) &&
      Date.parse(state.now) > Date.parse(inv.dueAt)
    ) {
      inv.status = "OVERDUE";
      state.log.push({
        seq: ++seq,
        at: state.now,
        lane: "prog",
        text: `${inv.bl} 만기 경과 → 연체 · 새 청구서 자동 승인 중단`,
      });
    }
  }

  state.version = prev.version + 1;
  return state;
}

type Logger = (lane: LogEntry["lane"], text: string, ix?: string) => void;

// 추가 청구 지급: 여신 → 선사, 새 대출(만기 = 지급일 + termDays)
function payAdjustment(state: LedgerState, adj: Invoice, log: Logger) {
  const carrier = getCarrier(state, adj.carrierId);
  const amount = sum(adj.lines);
  const fee = bps(amount, state.config.feeBps);
  adj.draws.push({ amount, at: state.now });
  adj.feeTotal = fee;
  adj.status = "SETTLED";
  adj.settledAt = state.now;
  adj.dueAt = dueFrom(state, state.now);
  carrier.received += amount - fee;
  carrier.feesPaid += fee;
  state.platformFees += fee;
  state.lenderDisbursed += amount;
  log("prog", `여신 → ${carrier.name} ${fmt(amount - fee)} · 수수료 ${fmt(fee)} · 대출 ${fmt(amount)} (만기 ${kstDate(adj.dueAt)})`);
}

function dueFrom(state: LedgerState, at: string) {
  return new Date(Math.floor((Date.parse(at) + KST) / DAY) * DAY - KST + (state.config.termDays + 1) * DAY - 1000).toISOString();
}

function issueFromManifest(state: LedgerState, m: ManifestEntry, auto: boolean, log: Logger, override?: ChargeLine[]) {
  const carrier = getCarrier(state, m.carrierId);
  const s = matchShipper(state, m);
  if (!s) throw new DomainError("플랫폼에 가입하지 않은 화주");
  if (state.invoices.some((i) => i.kind === "MAIN" && i.bl === m.bl && i.status !== "REJECTED"))
    throw new DomainError("같은 B/L의 청구서가 이미 있음");
  const lines = override?.length ? override : tariffLines(carrier, m.containers);
  if (sum(lines) <= 0) throw new DomainError("청구 금액이 0원");
  const check = ruleCheck(state, s, carrier.id, lines);
  const bufferBps = s.rule?.bufferBps ?? state.config.bufferBps;
  const inv: Invoice = {
    id: m.bl,
    kind: "MAIN",
    parentId: null,
    reason: null,
    bl: m.bl,
    blType: m.blType,
    shipperId: s.id,
    carrierId: carrier.id,
    vessel: m.vessel,
    voyage: m.voyage,
    eta: m.eta,
    containers: m.containers.map((x) => x.no),
    lines,
    extraLines: [],
    status: "PENDING_APPROVAL",
    autoIssued: auto,
    autoApproved: false,
    reserved: 0,
    bufferBps,
    draws: [],
    feeTotal: 0,
    repaidAmount: 0,
    interestPaid: 0,
    doId: null,
    issuedAt: state.now,
    arrivedAt: null,
    releasedAt: null,
    settledAt: null,
    dueAt: null,
    repaidAt: null,
    releasedReserve: 0,
    lateReturnDays: null,
  };
  if (auto) {
    log("srv", `${carrier.name} 시스템: ${m.vessel} 입항 ${carrier.leadDays}일 전 · 적하목록 수하인 ${s.name} 매칭 (사업자번호)`);
    log("srv", `요율표로 예상 청구 ${fmt(sum(lines))}원 계산 → ${carrier.name} 시스템 키로 서명`, "issue_invoice");
  } else {
    log("wallet", `${carrier.name}가 청구서 ${m.bl} · ${fmt(sum(lines))}원 발행 서명`, "issue_invoice");
  }
  if (check.ok) {
    inv.status = "RESERVED";
    inv.autoApproved = true;
    inv.reserved = bps(sum(lines), bufferBps);
    const before = creditLine(state, s.id).reserved;
    state.invoices.push(inv);
    log("prog", `화주 규칙 통과 → 입항 대기 · 예약 ${fmt(before)} → ${fmt(before + inv.reserved)}`);
  } else if (s.rule?.overflow === "REJECT" && check.reason !== "가용 한도 부족") {
    inv.status = "REJECTED";
    state.invoices.push(inv);
    log("prog", `규칙 불통과(${check.reason}) → 자동 거절`);
  } else {
    state.invoices.push(inv);
    log("prog", `규칙 불통과(${check.reason}) → 승인 대기`);
  }
  log("idx", "화주·선사에 알림 · 화면 갱신");
}

export function kstDate(iso: string | null) {
  if (!iso) return "";
  const d = new Date(Date.parse(iso) + KST);
  return `${d.getUTCMonth() + 1}/${String(d.getUTCDate()).padStart(2, "0")}`;
}
