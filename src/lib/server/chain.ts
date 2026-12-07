import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { DdPass, MODE, decodeInvoice, num, type RoleKeys } from "@/lib/chain/ddpass";
import idl from "@/lib/chain/idl/ddpass.json";
import { DomainError } from "@/lib/domain/engine";
import type { ChainInfo, Invoice, LedgerState, LogEntry } from "@/lib/domain/types";

// 체인 모드 (LEDGER=chain): 엔진으로 액션을 검증한 뒤 바뀐 부분을 instruction으로 보내고,
// 화면의 핵심 값(상태·금액·D/O·선사 수령액·담보)은 체인 계정에서 다시 읽어 덮어쓴다.
// 적하목록·회사명·요율표·로그 문구는 체인 밖 데이터라 서버 메모리에 그대로 둔다.
//
// 환경변수
//   DDPASS_RPC       기본 http://127.0.0.1:8899  (devnet: https://api.devnet.solana.com)
//   DDPASS_KEYS_DIR  역할 키 폴더 (admin, lender, attester, oracle, gate, fee). 기본 ../program/keys
//   DDPASS_KEYS_JSON 위 대신 {"admin":[...],...} 한 덩어리 (Vercel 등)

const RPC = process.env.DDPASS_RPC ?? "http://127.0.0.1:8899";
const CLUSTER = RPC.includes("devnet") ? "devnet" : RPC.includes("mainnet") ? "mainnet-beta" : "localnet";
const EXPLORER = CLUSTER === "localnet" ? `?cluster=custom&customUrl=${encodeURIComponent(RPC)}` : `?cluster=${CLUSTER}`;
const ROLES = ["admin", "lender", "attester", "oracle", "gate", "fee"] as const;

type Ctx = { dd: DdPass; mint: PublicKey };
const g = globalThis as unknown as { __chain?: Promise<Ctx>; __chainRead?: { at: number; data: Awaited<ReturnType<DdPass["all"]>> } };

function loadKeys(): RoleKeys {
  let raw: Record<string, number[]> = {};
  if (process.env.DDPASS_KEYS_JSON) raw = JSON.parse(process.env.DDPASS_KEYS_JSON);
  else {
    const dir = process.env.DDPASS_KEYS_DIR ?? path.resolve(process.cwd(), "../program/keys");
    for (const r of ROLES) {
      const f = path.join(dir, `${r}.json`);
      if (fs.existsSync(f)) raw[r] = JSON.parse(fs.readFileSync(f, "utf8"));
    }
  }
  const kp = (r: string) => (raw[r] ? Keypair.fromSecretKey(Uint8Array.from(raw[r])) : Keypair.generate());
  return {
    admin: kp("admin"),
    lender: kp("lender"),
    attester: kp("attester"),
    oracle: kp("oracle"),
    gate: kp("gate"),
    fee: kp("fee"),
    carriers: {},
    shippers: {},
  };
}

async function boot(): Promise<Ctx> {
  const conn = new Connection(RPC, "confirmed");
  const dd = new DdPass(conn, idl as never, loadKeys());
  const k = dd.keys;
  if (CLUSTER === "localnet" && (await conn.getBalance(k.admin.publicKey)) < 10 * LAMPORTS_PER_SOL) {
    await conn.confirmTransaction(await conn.requestAirdrop(k.admin.publicKey, 100 * LAMPORTS_PER_SOL), "confirmed");
  }
  for (const r of [k.lender, k.attester, k.oracle, k.gate, k.fee]) await dd.fund(r.publicKey, CLUSTER === "localnet" ? 2 : 0.2);
  let cfg = await dd.config();
  if (!cfg) {
    const mint = await dd.createKrwMint();
    await dd.initConfig(mint, { phase: 2, settleMode: MODE.RECORD, timeOffset: 0 });
    cfg = await dd.config();
  }
  return { dd, mint: cfg.krwMint as PublicKey };
}

export function chainCtx() {
  if (!g.__chain) {
    g.__chain = boot();
    g.__chain.catch(() => (g.__chain = undefined));
  }
  return g.__chain;
}

function chainError(e: unknown): DomainError {
  const any = e as { error?: { errorMessage?: string }; logs?: string[]; message?: string };
  const msg =
    any?.error?.errorMessage ??
    any?.logs?.find((l) => l.includes("Error Message:"))?.split("Error Message:")[1]?.trim() ??
    any?.message?.split("\n")[0] ??
    String(e);
  return new DomainError(`체인에서 거절: ${msg}`);
}

const PER_RUN_SOL = CLUSTER === "localnet" ? 1 : 0.08;

/** 장면 처음부터: 이번 실행용 선사·화주 키를 새로 만들어 깨끗한 계정으로 시작한다 (체인은 되돌릴 수 없으므로) */
export async function chainReset(seed: LedgerState): Promise<LogEntry[]> {
  const { dd, mint } = await chainCtx();
  try {
    dd.keys.carriers = Object.fromEntries(seed.carriers.map((c) => [c.id, Keypair.generate()]));
    dd.keys.shippers = Object.fromEntries(seed.shippers.map((s) => [s.id, Keypair.generate()]));
    dd.runTag = Math.random().toString(36).slice(2, 4);
    for (const kp of [...Object.values(dd.keys.carriers), ...Object.values(dd.keys.shippers)]) await dd.fund(kp.publicKey, PER_RUN_SOL);
    const cfg = await dd.config();
    await dd.setParams(Math.max(cfg.phase, 2), cfg.settleMode, cfg.timeOffset.toNumber());
    await dd.setTime(seed.now);
    for (const c of seed.carriers) await dd.registerCarrier(c.id, c.name.slice(0, 10), c.freeDays, c.tariff.stgPerDay);
    for (const s of seed.shippers) {
      await dd.initShipper(s.id, s.bizNo);
      await dd.mintKrw(mint, dd.keys.shippers[s.id].publicKey, s.walletStable);
      for (const a of s.attestations) await dd.attestCollateral(s.id, a.value, a.pledged, a.expiresAt);
    }
    g.__chainRead = undefined;
    return [{ seq: 0, at: seed.now, lane: "chain", text: `새 데모 실행 · 선사 ${seed.carriers.length} · 화주 ${seed.shippers.length} 계정 초기화`, ix: "init", tx: dd.lastSig ?? undefined }];
  } catch (e) {
    throw chainError(e);
  }
}

const sameRule = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const invKey = (dd: DdPass, inv: Invoice) =>
  inv.kind === "MAIN" ? dd.invoicePda(inv.carrierId, inv.bl) : dd.invoicePda(inv.carrierId, inv.bl, 1, Number(inv.id.split("-A")[1] ?? 1));

/** prev → next 엔진 상태 차이를 instruction으로 보낸다. 실패하면 DomainError (액션 전체 취소) */
export async function chainSync(prev: LedgerState, next: LedgerState): Promise<LogEntry[]> {
  const { dd, mint } = await chainCtx();
  if (!Object.keys(dd.keys.shippers).length) await chainReset(prev);
  const out: LogEntry[] = [];
  const cfg = await dd.config();
  const mode = cfg.settleMode as number;
  const m = mode === MODE.TRANSFER ? mint : null;
  const note = (text: string, ix: string) => out.push({ seq: 0, at: next.now, lane: "chain", text, ix, tx: dd.lastSig ?? undefined });
  try {
    if (prev.now !== next.now) {
      await dd.setTime(next.now);
      note("데모 시계 이동 (Config.time_offset)", "set_params");
    }
    for (const s of next.shippers) {
      const p = prev.shippers.find((x) => x.id === s.id)!;
      const d = s.stableLocked - p.stableLocked;
      if (d > 0) {
        await dd.lockStable(s.id, mint, d);
        note(`원화 스테이블코인 ${d.toLocaleString("ko-KR")} 금고로 이체`, "lock_stable");
      } else if (d < 0) {
        await dd.unlockStable(s.id, mint, -d);
        note(`원화 스테이블코인 ${(-d).toLocaleString("ko-KR")} 반환`, "unlock_stable");
      }
      for (const a of s.attestations) {
        const pa = p.attestations.find((x) => x.id === a.id);
        if (!pa || pa.value !== a.value || pa.pledged !== a.pledged) {
          await dd.attestCollateral(s.id, a.value, a.pledged, a.expiresAt);
          note(`여신기관 한도 승인 (${a.value.toLocaleString("ko-KR")}원)`, "attest_collateral");
        }
      }
      if (s.rule && !sameRule(s.rule, p.rule)) {
        await dd.setAutoRule(s.id, s.rule);
        note("자동승인 규칙 저장", "set_auto_rule");
      }
    }
    // 새 청구서
    for (const inv of next.invoices.filter((i) => !prev.invoices.some((x) => x.id === i.id))) {
      if (inv.kind === "MAIN") {
        await dd.issueInvoice(inv.carrierId, inv.shipperId, {
          bl: inv.bl,
          vessel: inv.vessel,
          etaIso: inv.eta,
          containers: inv.containers.length,
          items: inv.lines.map((l) => ({ code: l.code, amount: l.amount })),
        });
        note(`청구서 ${inv.bl} 생성 (선사 시스템 키)`, "issue_invoice");
      } else {
        const parent = next.invoices.find((x) => x.id === inv.parentId)!;
        await dd.addCharge(inv.carrierId, invKey(dd, parent), dd.shipperPda(inv.shipperId), inv.bl, Number(inv.id.split("-A")[1]), inv.lines.map((l) => ({ code: l.code, amount: l.amount })), inv.reason ?? "");
        note(`추가 청구 ${inv.id} 생성`, "add_charge");
      }
    }
    // 상태 변화
    const arrivals: Record<string, Invoice[]> = {};
    for (const v of Object.keys(next.vesselArrivals)) if (!prev.vesselArrivals[v]) arrivals[v] = [];
    for (const inv of next.invoices) {
      const p = prev.invoices.find((x) => x.id === inv.id);
      if (!p || p.status === inv.status) continue;
      const key = invKey(dd, inv);
      const from = p.status;
      const to = inv.status;
      if (from === "PENDING_APPROVAL" && (to === "RESERVED" || to === "SETTLED")) {
        await dd.approveInvoice(inv.shipperId, key, dd.carrierPda(inv.carrierId));
        note(`화주 승인 ${inv.id}`, "approve_invoice");
      } else if (from === "PENDING_APPROVAL" && to === "REJECTED") {
        await dd.approveInvoice(inv.shipperId, key, dd.carrierPda(inv.carrierId), true);
        note(`화주 거절 ${inv.id}`, "reject_invoice");
      } else if (to === "DO_ISSUED") {
        (arrivals[inv.vessel] ??= []).push(inv);
      } else if (from === "DO_ISSUED" && to === "RELEASED") {
        await dd.markReleased(key);
        note(`D/O ${inv.doId} 사용 처리 (게이트 키)`, "mark_released");
      } else if (from === "RELEASED" && to === "SETTLED") {
        await dd.finalizeInvoice(inv.carrierId, key, dd.shipperPda(inv.shipperId), inv.extraLines.map((l) => ({ code: l.code, amount: l.amount })), mint);
        note(`최종 금액 확정 ${inv.bl}`, "finalize_invoice");
      } else if (to === "REPAID") {
        await dd.repay(inv.shipperId, key, mint);
        note(`상환 ${inv.repaidAmount.toLocaleString("ko-KR")}`, "repay");
      } else if (to === "OVERDUE") {
        await dd.markOverdue(key, dd.shipperPda(inv.shipperId));
        note(`연체 표시 ${inv.bl}`, "mark_overdue");
      }
    }
    for (const [vessel, invs] of Object.entries(arrivals)) {
      await dd.arriveAndPay(
        vessel,
        invs.map((i) => ({ pubkey: invKey(dd, i), carrierAuthority: dd.keys.carriers[i.carrierId].publicKey, bl: i.bl })),
        mode,
        m,
      );
      note(
        invs.length ? `입항 증명 + 지급·D/O ${invs.length}건 한 트랜잭션 (${mode === MODE.RECORD ? "여신기관 지급 확인 서명" : "유동성 풀에서 선사로 실제 이체"})` : `입항 증명 ${vessel}`,
        invs.length ? "attest_arrival + pay_and_issue_do" : "attest_arrival",
      );
    }
  } catch (e) {
    throw e instanceof DomainError ? e : chainError(e);
  } finally {
    g.__chainRead = undefined;
  }
  return out;
}

async function readChain(dd: DdPass) {
  const c = g.__chainRead;
  if (c && Date.now() - c.at < 1200) return c.data;
  const data = await dd.all();
  g.__chainRead = { at: Date.now(), data };
  return data;
}

/** 엔진 상태의 핵심 값을 체인 계정 값으로 덮어쓴다 (체인이 기준) */
export async function chainView(state: LedgerState): Promise<LedgerState> {
  const info: ChainInfo = { cluster: CLUSTER, programId: "", explorer: EXPLORER, settleMode: "RECORD", phase: 0 };
  let dd: DdPass;
  try {
    dd = (await chainCtx()).dd;
    info.programId = dd.programId.toBase58();
    if (!Object.keys(dd.keys.shippers).length) return { ...state, chain: { ...info, error: "아직 체인 실행이 없습니다. /demo에서 장면 0으로 시작하세요." } };
    const all = await readChain(dd);
    info.settleMode = all.config.settleMode === MODE.TRANSFER ? "TRANSFER" : "RECORD";
    info.phase = all.config.phase;
    const vault = all.poolVault;
    info.pool = { vault, lent: num(all.config.poolLent), shares: num(all.config.poolShares) };
    const s = structuredClone(state);
    const byKey = <T extends { publicKey: PublicKey }>(xs: T[]) => new Map(xs.map((x) => [x.publicKey.toBase58(), x]));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const invs = byKey<any>(all.invoices), dos = byKey<any>(all.dos), carriers = byKey<any>(all.carriers), shippers = byKey<any>(all.shippers), atts = byKey<any>(all.attestations);
    for (const inv of s.invoices) {
      const k = invKey(dd, inv);
      const a = invs.get(k.toBase58());
      if (!a) continue;
      const v = decodeInvoice(a.account);
      inv.status = v.status as Invoice["status"];
      inv.reserved = v.reserved;
      inv.draws = v.draws;
      inv.feeTotal = v.feeTotal;
      inv.arrivedAt = v.arrivedAt;
      inv.releasedAt = v.releasedAt;
      inv.settledAt = v.settledAt;
      inv.dueAt = v.dueAt;
      inv.repaidAt = v.repaidAt;
      if (v.repaid) {
        inv.repaidAmount = v.repaid;
        inv.interestPaid = v.interest;
      }
      const d = dos.get(dd.doPda(k).toBase58());
      const sd = inv.doId ? s.dos.find((x) => x.id === inv.doId) : null;
      if (d && sd) {
        sd.status = d.account.status === 1 ? "RELEASED" : "ISSUED";
        sd.releasedAt = d.account.releasedAt.toNumber() ? new Date(d.account.releasedAt.toNumber() * 1000).toISOString() : null;
      }
    }
    for (const c of s.carriers) {
      const kp = dd.keys.carriers[c.id];
      const a = kp && carriers.get(dd.carrierPda(c.id).toBase58());
      if (a) {
        c.received = num(a.account.received);
        c.feesPaid = num(a.account.feesPaid);
      }
    }
    for (const sh of s.shippers) {
      const kp = dd.keys.shippers[sh.id];
      const pda = kp && dd.shipperPda(sh.id);
      const a = pda && shippers.get(pda.toBase58());
      if (!a) continue;
      sh.stableLocked = num(a.account.stableLocked);
      const att = atts.get(dd.attPda(pda).toBase58());
      if (att && sh.attestations[0]) {
        sh.attestations[0].value = num(att.account.value);
        sh.attestations[0].pledged = att.account.pledged;
      }
    }
    return { ...s, chain: info };
  } catch (e) {
    return { ...state, chain: { ...info, error: chainError(e).message } };
  }
}

/** 단계·정산 모드 바꾸기 (/demo). TRANSFER로 가면 데모 유동성 공급자(여신기관 키)가 풀에 예치한다 */
export async function chainSetMode(phase: number, settleMode: number) {
  const { dd, mint } = await chainCtx();
  const cfg = await dd.config();
  await dd.setParams(phase, settleMode, cfg.timeOffset.toNumber());
  if (settleMode === MODE.TRANSFER) {
    const p = await dd.pool();
    if (p.vault < 50_000_000) await dd.depositLiquidity(mint, dd.keys.lender, 100_000_000);
  }
  g.__chainRead = undefined;
  return dd.lastSig;
}
