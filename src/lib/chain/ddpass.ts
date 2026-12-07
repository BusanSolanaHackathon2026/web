// D&D Pass 온체인 프로그램 클라이언트 (서버 전용).
// 웹 서버(/api/*)와 검증 스크립트(program/tests/flow.ts)가 같이 쓴다.
// Node의 타입 제거 실행과 Next 번들 양쪽에서 돌도록: 로컬 import 없음, enum 없음.

import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SYSVAR_CLOCK_PUBKEY,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";

export const ITEM: Record<string, number> = { THC: 0, DOC: 1, WHF: 2, CCF: 3, STG: 4, DET: 5, ETC: 6 };
export const ITEM_CODE = ["THC", "DOC", "WHF", "CCF", "STG", "DET", "ETC"];
export const STATUS = ["PENDING_APPROVAL", "RESERVED", "DO_ISSUED", "RELEASED", "SETTLED", "REPAID", "OVERDUE", "REJECTED"];
export const MODE = { RECORD: 0, TRANSFER: 1 };

export type RoleKeys = {
  admin: Keypair;
  lender: Keypair;
  attester: Keypair;
  oracle: Keypair;
  gate: Keypair;
  fee: Keypair;
  carriers: Record<string, Keypair>;
  shippers: Record<string, Keypair>;
};

export type Item = { code: string; amount: number };

// ESM에서 CJS 패키지를 불러오면 default 아래에 들어가는 경우가 있어 둘 다 받는다
const AN: typeof anchor = (anchor as unknown as { default?: typeof anchor }).default ?? anchor;
const enc = new TextEncoder();
const BN = AN.BN;

export function bytes16(s: string): number[] {
  const b = enc.encode(s);
  if (b.length > 16) throw new Error(`16바이트 초과: ${s}`);
  const out = new Array(16).fill(0);
  b.forEach((x, i) => (out[i] = x));
  return out;
}
export function str16(b: number[] | Uint8Array): string {
  const arr = Array.from(b);
  const end = arr.indexOf(0);
  return new TextDecoder().decode(Uint8Array.from(end < 0 ? arr : arr.slice(0, end)));
}
export async function sha256(s: string): Promise<number[]> {
  const h = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return Array.from(new Uint8Array(h));
}
const n = (v: unknown) => (v && typeof (v as { toNumber?: unknown }).toNumber === "function" ? (v as InstanceType<typeof BN>).toNumber() : Number(v));
// Anchor 0.30은 선택 계정에 null을 넘기면 "없음"으로 처리하지만 타입은 막고 있어 우회한다
const opt = (x: PublicKey | null) => x as unknown as PublicKey;
export const iso = (sec: number) => (sec ? new Date(sec * 1000).toISOString() : null);

class NodeWallet {
  payer: Keypair;
  constructor(payer: Keypair) {
    this.payer = payer;
  }
  get publicKey() {
    return this.payer.publicKey;
  }
  async signTransaction<T extends Transaction>(tx: T): Promise<T> {
    tx.partialSign(this.payer);
    return tx;
  }
  async signAllTransactions<T extends Transaction>(txs: T[]): Promise<T[]> {
    txs.forEach((t) => t.partialSign(this.payer));
    return txs;
  }
}

export class DdPass {
  conn: Connection;
  keys: RoleKeys;
  program: anchor.Program;
  programId: PublicKey;
  /** 마지막 트랜잭션 서명 (화면 로그에 Explorer 링크로 붙인다) */
  lastSig: string | null = null;
  /** 실행 태그: 체인 원장은 되돌릴 수 없어서, 실행마다 선박 이름 뒤에 붙여 입항 기록을 새로 만든다 */
  runTag = "";

  constructor(conn: Connection, idl: anchor.Idl, keys: RoleKeys) {
    this.conn = conn;
    this.keys = keys;
    const provider = new AN.AnchorProvider(conn, new NodeWallet(keys.admin) as unknown as anchor.Wallet, { commitment: "confirmed" });
    this.program = new AN.Program(idl, provider);
    this.programId = this.program.programId;
  }

  // ── PDA ──
  pda(...seeds: (Uint8Array | number[] | PublicKey | string)[]) {
    const b = seeds.map((s) => (s instanceof PublicKey ? s.toBuffer() : typeof s === "string" ? Buffer.from(s) : Buffer.from(s)));
    return PublicKey.findProgramAddressSync(b, this.programId)[0];
  }
  get configPda() {
    return this.pda("config");
  }
  /** 3단계 유동성 풀 금고 (권한 = Config PDA, 자금은 공급자 지분) */
  get poolVault() {
    return this.pda("pool_vault");
  }
  lpPda(provider: PublicKey) {
    return this.pda("lp", provider);
  }
  carrierPda(id: string) {
    return this.pda("carrier", this.keys.carriers[id].publicKey);
  }
  shipperPda(id: string) {
    return this.pda("shipper", this.keys.shippers[id].publicKey);
  }
  attPda(shipper: PublicKey) {
    return this.pda("att", shipper, this.keys.attester.publicKey);
  }
  lockVault(shipper: PublicKey) {
    return this.pda("lock", shipper);
  }
  invoicePda(carrierId: string, bl: string, kind = 0, seq = 0) {
    return this.pda("inv", this.carrierPda(carrierId), bytes16(bl), [kind], [seq]);
  }
  /** 체인에 올리는 선박 이름 (16바이트, 실행 태그 포함) */
  chainVessel(vessel: string) {
    return this.runTag ? `${vessel.slice(0, 15 - this.runTag.length)}#${this.runTag}` : vessel;
  }
  arrivalPda(vessel: string) {
    return this.pda("arr", bytes16(this.chainVessel(vessel)));
  }
  doPda(invoice: PublicKey) {
    return this.pda("do", invoice);
  }

  // ── 시계 ──
  async chainClock(): Promise<number> {
    const acc = await this.conn.getAccountInfo(SYSVAR_CLOCK_PUBKEY, "confirmed");
    if (!acc) throw new Error("Clock sysvar 없음");
    return Number(acc.data.readBigInt64LE(32));
  }
  async config() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this.program.account as any).config.fetchNullable(this.configPda);
  }
  /** 데모 시계: now = Clock + offset 이 target이 되게 offset을 맞춘다 */
  async setTime(targetIso: string) {
    const cfg = await this.config();
    const offset = Math.floor(Date.parse(targetIso) / 1000) - (await this.chainClock());
    return this.setParams(cfg.phase, cfg.settleMode, offset);
  }
  async setParams(phase: number, settleMode: number, offset: number) {
    return this.send(
      this.program.methods.setParams(phase, settleMode, new BN(offset)).accountsPartial({ admin: this.keys.admin.publicKey, config: this.configPda }),
      [],
    );
  }

  // ── 실행 도우미 ──
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async send(builder: any, signers: Keypair[]) {
    const sig: string = await builder.signers(signers).rpc({ commitment: "confirmed" });
    this.lastSig = sig;
    return sig;
  }

  // ── 초기 설정 (데모 seed) ──
  async fund(to: PublicKey, sol = 2) {
    const bal = await this.conn.getBalance(to);
    if (bal >= sol * 1e9 * 0.5) return;
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: this.keys.admin.publicKey, toPubkey: to, lamports: Math.floor(sol * 1e9) }));
    await AN.web3.sendAndConfirmTransaction(this.conn, tx, [this.keys.admin], { commitment: "confirmed" });
  }

  async createKrwMint() {
    return createMint(this.conn, this.keys.admin, this.keys.admin.publicKey, null, 0);
  }
  async ata(mint: PublicKey, owner: PublicKey) {
    return (await getOrCreateAssociatedTokenAccount(this.conn, this.keys.admin, mint, owner)).address;
  }
  async mintKrw(mint: PublicKey, owner: PublicKey, amount: number) {
    const to = await this.ata(mint, owner);
    await mintTo(this.conn, this.keys.admin, mint, to, this.keys.admin, amount);
    return to;
  }
  /** 유동성 공급 (데모: 여신기관 키가 공급자. 데모 원화 스테이블코인을 먼저 발행해 준다) */
  async depositLiquidity(mint: PublicKey, provider: Keypair, amount: number) {
    const from = await this.mintKrw(mint, provider.publicKey, amount);
    return this.send(
      this.program.methods.depositLiquidity(new BN(amount)).accountsPartial({
        provider: provider.publicKey,
        config: this.configPda,
        poolVault: this.poolVault,
        providerAta: from,
        position: this.lpPda(provider.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
      }),
      [provider],
    );
  }
  async withdrawLiquidity(mint: PublicKey, provider: Keypair, shares: number) {
    return this.send(
      this.program.methods.withdrawLiquidity(new BN(shares)).accountsPartial({
        provider: provider.publicKey,
        config: this.configPda,
        poolVault: this.poolVault,
        providerAta: await this.ata(mint, provider.publicKey),
        position: this.lpPda(provider.publicKey),
        tokenProgram: TOKEN_PROGRAM_ID,
      }),
      [provider],
    );
  }
  async pool() {
    const cfg = await this.config();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lp = await (this.program.account as any).lpPosition.fetchNullable(this.lpPda(this.keys.lender.publicKey));
    const vault = Number((await this.conn.getTokenAccountBalance(this.poolVault)).value.amount);
    return { vault, lent: n(cfg.poolLent), shares: n(cfg.poolShares), lenderShares: lp ? n(lp.shares) : 0 };
  }
  async pooled(invoice: PublicKey): Promise<boolean> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(await (this.program.account as any).invoice.fetch(invoice)).pooled;
  }

  async initConfig(mint: PublicKey, p: { phase: number; settleMode: number; timeOffset: number }) {
    const k = this.keys;
    return this.send(
      this.program.methods
        .initConfig({
          lender: k.lender.publicKey,
          attester: k.attester.publicKey,
          oracle: k.oracle.publicKey,
          gate: k.gate.publicKey,
          feeWallet: k.fee.publicKey,
          phase: p.phase,
          settleMode: p.settleMode,
          ltvStableBps: 9000,
          ltvSecurityBps: 10000, // 여신기관 승인 한도를 그대로 반영
          feeBps: 50,
          bufferBps: 12000,
          aprBps: 1200,
          termDays: 10,
          timeOffset: new BN(p.timeOffset),
        })
        .accountsPartial({ admin: k.admin.publicKey, config: this.configPda, krwMint: mint, poolVault: this.poolVault, tokenProgram: TOKEN_PROGRAM_ID }),
      [],
    );
  }

  async registerCarrier(id: string, name: string, freeDays: number, stgPerDay: number) {
    return this.send(
      this.program.methods
        .registerCarrier(name, freeDays, new BN(stgPerDay))
        .accountsPartial({ admin: this.keys.admin.publicKey, config: this.configPda, carrierAuthority: this.keys.carriers[id].publicKey, carrier: this.carrierPda(id) }),
      [],
    );
  }

  async initShipper(id: string, bizNo: string) {
    const kp = this.keys.shippers[id];
    return this.send(
      this.program.methods
        .initShipper(await sha256(bizNo))
        .accountsPartial({ payer: this.keys.admin.publicKey, authority: kp.publicKey, shipper: this.shipperPda(id) }),
      [kp],
    );
  }

  // ── instruction (mock 엔진 액션과 1:1) ──
  async attestCollateral(shipperId: string, value: number, pledged: boolean, expiresIso: string) {
    const s = this.shipperPda(shipperId);
    return this.send(
      this.program.methods
        .attestCollateral(new BN(value), pledged, new BN(Math.floor(Date.parse(expiresIso) / 1000)), await sha256(`att:${value}:${pledged}`))
        .accountsPartial({ attester: this.keys.attester.publicKey, config: this.configPda, shipper: s, attestation: this.attPda(s) }),
      [this.keys.attester],
    );
  }

  async lockStable(shipperId: string, mint: PublicKey, amount: number) {
    const kp = this.keys.shippers[shipperId];
    const s = this.shipperPda(shipperId);
    return this.send(
      this.program.methods.lockStable(new BN(amount)).accountsPartial({
        authority: kp.publicKey,
        config: this.configPda,
        shipper: s,
        krwMint: mint,
        shipperAta: await this.ata(mint, kp.publicKey),
        lockVault: this.lockVault(s),
        tokenProgram: TOKEN_PROGRAM_ID,
      }),
      [kp],
    );
  }

  async unlockStable(shipperId: string, mint: PublicKey, amount: number) {
    const kp = this.keys.shippers[shipperId];
    const s = this.shipperPda(shipperId);
    return this.send(
      this.program.methods.unlockStable(new BN(amount)).accountsPartial({
        authority: kp.publicKey,
        config: this.configPda,
        shipper: s,
        shipperAta: await this.ata(mint, kp.publicKey),
        lockVault: this.lockVault(s),
        tokenProgram: TOKEN_PROGRAM_ID,
      }),
      [kp],
    );
  }

  async setAutoRule(shipperId: string, rule: { carriers: string[]; items: string[]; perInvoiceCap: number; bufferBps: number; overflow: string }) {
    const kp = this.keys.shippers[shipperId];
    const mask = rule.items.reduce((m, c) => m | (1 << ITEM[c]), 0);
    return this.send(
      this.program.methods
        .setAutoRule({
          carriers: rule.carriers.filter((c) => this.keys.carriers[c]).map((c) => this.carrierPda(c)),
          items: mask,
          perInvoiceCap: new BN(rule.perInvoiceCap),
          bufferBps: rule.bufferBps,
          rejectOverflow: rule.overflow === "REJECT",
        })
        .accountsPartial({ authority: kp.publicKey, shipper: this.shipperPda(shipperId) }),
      [kp],
    );
  }

  async issueInvoice(carrierId: string, shipperId: string, a: { bl: string; vessel: string; etaIso: string; containers: number; items: Item[] }) {
    const ck = this.keys.carriers[carrierId];
    return this.send(
      this.program.methods
        .issueInvoice({
          bl: bytes16(a.bl),
          vessel: bytes16(this.chainVessel(a.vessel)),
          eta: new BN(Math.floor(Date.parse(a.etaIso) / 1000)),
          containers: a.containers,
          items: a.items.map((x) => ({ code: ITEM[x.code], amount: new BN(x.amount) })),
        })
        .accountsPartial({
          carrierAuthority: ck.publicKey,
          config: this.configPda,
          carrier: this.carrierPda(carrierId),
          shipper: this.shipperPda(shipperId),
          invoice: this.invoicePda(carrierId, a.bl),
        }),
      [ck],
    );
  }

  async approveInvoice(shipperId: string, invoice: PublicKey, carrier: PublicKey, reject = false) {
    const kp = this.keys.shippers[shipperId];
    const m = reject ? this.program.methods.rejectInvoice() : this.program.methods.approveInvoice();
    return this.send(m.accountsPartial({ authority: kp.publicKey, config: this.configPda, shipper: this.shipperPda(shipperId), carrier, invoice }), [kp]);
  }

  async attestArrival(vessel: string) {
    return this.send(
      this.program.methods.attestArrival(bytes16(this.chainVessel(vessel))).accountsPartial({ oracle: this.keys.oracle.publicKey, config: this.configPda, arrival: this.arrivalPda(vessel) }),
      [this.keys.oracle],
    );
  }

  /** 입항 오라클 tx: attest_arrival + (예약된 청구서마다) pay_and_issue_do 를 한 트랜잭션에 */
  async arriveAndPay(vessel: string, invoices: { pubkey: PublicKey; carrierAuthority: PublicKey; bl: string }[], mode: number, mint: PublicKey | null) {
    const ixs = [];
    const arrival = this.arrivalPda(vessel);
    const existing = await this.conn.getAccountInfo(arrival);
    if (!existing) {
      ixs.push(
        await this.program.methods.attestArrival(bytes16(this.chainVessel(vessel))).accountsPartial({ oracle: this.keys.oracle.publicKey, config: this.configPda, arrival }).instruction(),
      );
    }
    for (const inv of invoices) ixs.push(await this.payIx(inv, mode, mint));
    const tx = new Transaction().add(...ixs);
    // 오라클은 입항 증명을 넣을 때, 또는 TRANSFER 모드의 지급 실행자일 때만 서명한다
    const signers = [this.keys.admin, ...(!existing || mode !== MODE.RECORD ? [this.keys.oracle] : []), ...(mode === MODE.RECORD ? [this.keys.lender] : [])];
    const sig = await AN.web3.sendAndConfirmTransaction(this.conn, tx, signers, { commitment: "confirmed" });
    this.lastSig = sig;
    return sig;
  }

  async payIx(inv: { pubkey: PublicKey; carrierAuthority: PublicKey; bl: string }, mode: number, mint: PublicKey | null) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const acc = await (this.program.account as any).invoice.fetch(inv.pubkey);
    const transfer = mode === MODE.TRANSFER && mint;
    const executor = mode === MODE.RECORD ? this.keys.lender.publicKey : this.keys.oracle.publicKey;
    return this.program.methods
      .payAndIssueDo(await sha256(`pay:${inv.bl}`), await sha256(`do-pdf:${inv.bl}`))
      .accountsPartial({
        executor,
        config: this.configPda,
        invoice: inv.pubkey,
        shipper: acc.shipper,
        carrier: acc.carrier,
        arrival: this.pda("arr", acc.vessel),
        deliveryOrder: this.doPda(inv.pubkey),
        poolVault: opt(transfer ? this.poolVault : null),
        carrierAta: opt(transfer ? await this.ata(mint, inv.carrierAuthority) : null),
        feeAta: opt(transfer ? await this.ata(mint, this.keys.fee.publicKey) : null),
        tokenProgram: opt(transfer ? TOKEN_PROGRAM_ID : null),
      })
      .instruction();
  }

  async markReleased(invoice: PublicKey) {
    return this.send(
      this.program.methods.markReleased().accountsPartial({ gate: this.keys.gate.publicKey, config: this.configPda, deliveryOrder: this.doPda(invoice), invoice }),
      [this.keys.gate],
    );
  }

  async finalizeInvoice(carrierId: string, invoice: PublicKey, shipper: PublicKey, extra: Item[], mint: PublicKey | null) {
    const ck = this.keys.carriers[carrierId];
    const transfer = mint && (await this.pooled(invoice)) ? mint : null;
    return this.send(
      this.program.methods.finalizeInvoice(extra.map((x) => ({ code: ITEM[x.code], amount: new BN(x.amount) }))).accountsPartial({
        carrierAuthority: ck.publicKey,
        config: this.configPda,
        carrier: this.carrierPda(carrierId),
        shipper,
        invoice,
        poolVault: opt(transfer ? this.poolVault : null),
        carrierAta: opt(transfer ? await this.ata(transfer, ck.publicKey) : null),
        feeAta: opt(transfer ? await this.ata(transfer, this.keys.fee.publicKey) : null),
        tokenProgram: opt(transfer ? TOKEN_PROGRAM_ID : null),
      }),
      [ck],
    );
  }

  async addCharge(carrierId: string, parent: PublicKey, shipper: PublicKey, bl: string, seq: number, items: Item[], reason: string) {
    const ck = this.keys.carriers[carrierId];
    return this.send(
      this.program.methods
        .addCharge(seq, items.map((x) => ({ code: ITEM[x.code], amount: new BN(x.amount) })), await sha256(reason))
        .accountsPartial({
          carrierAuthority: ck.publicKey,
          config: this.configPda,
          carrier: this.carrierPda(carrierId),
          shipper,
          parent,
          invoice: this.invoicePda(carrierId, bl, 1, seq),
        }),
      [ck],
    );
  }

  async repay(shipperId: string, invoice: PublicKey, mint: PublicKey | null) {
    const kp = this.keys.shippers[shipperId];
    const transfer = mint && (await this.pooled(invoice)) ? mint : null;
    return this.send(
      this.program.methods.repay().accountsPartial({
        authority: kp.publicKey,
        config: this.configPda,
        shipper: this.shipperPda(shipperId),
        invoice,
        shipperAta: opt(transfer ? await this.ata(transfer, kp.publicKey) : null),
        poolVault: opt(transfer ? this.poolVault : null),
        tokenProgram: opt(transfer ? TOKEN_PROGRAM_ID : null),
      }),
      [kp],
    );
  }

  async markOverdue(invoice: PublicKey, shipper: PublicKey) {
    return this.send(this.program.methods.markOverdue().accountsPartial({ config: this.configPda, invoice, shipper }), []);
  }

  // ── 읽기 (인덱서) ──
  async all() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = this.program.account as any;
    const [config, carriers, shippers, attestations, invoices, arrivals, dos] = await Promise.all([
      this.config(),
      a.carrier.all(),
      a.shipper.all(),
      a.attestation.all(),
      a.invoice.all(),
      a.vesselArrival.all(),
      a.deliveryOrder.all(),
    ]);
    const poolVault = Number((await this.conn.getTokenAccountBalance(this.poolVault)).value.amount);
    return { config, carriers, shippers, attestations, invoices, arrivals, dos, poolVault };
  }
}

/** 청구서 계정 → 화면용 숫자 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function decodeInvoice(acc: any) {
  const items = acc.items.slice(0, acc.nItems).map((x: { code: number; amount: unknown }) => ({ code: ITEM_CODE[x.code], amount: n(x.amount) }));
  const extra = acc.extra.slice(0, acc.nExtra).map((x: { code: number; amount: unknown }) => ({ code: ITEM_CODE[x.code], amount: n(x.amount) }));
  const draws = acc.draws.slice(0, acc.nDraws).map((d: { amount: unknown; at: unknown }) => ({ amount: n(d.amount), at: iso(n(d.at)) as string }));
  return {
    bl: str16(acc.bl),
    vessel: str16(acc.vessel),
    kind: acc.kind === 0 ? "MAIN" : "ADJ",
    seq: acc.seq,
    status: STATUS[acc.status],
    autoApproved: acc.autoApproved,
    containers: acc.containers,
    items,
    extra,
    estimate: n(acc.estimate),
    reserved: n(acc.reserved),
    releasedReserve: n(acc.releasedReserve),
    bufferBps: acc.bufferBps,
    eta: iso(n(acc.eta)),
    issuedAt: iso(n(acc.issuedAt)),
    arrivedAt: iso(n(acc.arrivedAt)),
    releasedAt: iso(n(acc.releasedAt)),
    settledAt: iso(n(acc.settledAt)),
    dueAt: iso(n(acc.dueAt)),
    repaidAt: iso(n(acc.repaidAt)),
    draws,
    feeTotal: n(acc.feeTotal),
    repaid: n(acc.repaid),
    interest: n(acc.interest),
  };
}

export { Keypair, PublicKey, Connection };
export const num = n;
