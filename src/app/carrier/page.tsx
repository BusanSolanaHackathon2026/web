"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead, StatusBadge } from "@/components/ui";
import { invoiceTotal } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

// S5 선사 대시보드
export default function CarrierDashboard() {
  const { state } = useLedger();
  const router = useRouter();
  if (!state) return <Loading />;
  const me = state.carriers.find((c) => c.id === CARRIER_ID)!;
  const mine = state.invoices.filter((i) => i.carrierId === CARRIER_ID && i.status !== "REJECTED");
  const toFinalize = mine.filter((i) => i.status === "RELEASED");
  const lateNotices = mine.filter(
    (i) => i.kind === "MAIN" && i.lateReturnDays && !mine.some((a) => a.parentId === i.id && a.lines.some((l) => l.code === "DET")),
  );
  const waiting = mine.filter((i) => i.status === "RESERVED" || i.status === "PENDING_APPROVAL");

  return (
    <main className="page">
      <PageHead title="대시보드" desc="예상 청구는 입항 전에 자동으로 나가고, 입항하는 순간 수금과 D/O 발급이 끝납니다. 직접 할 일은 반출 후 최종 금액 확정뿐입니다.">
        <div className="row">
          <Link href="/carrier/arrivals" className="btn ghost">
            입항 예정 B/L
          </Link>
          <Link href="/carrier/invoices/new" className="btn pri">
            청구서 작성
          </Link>
        </div>
      </PageHead>

      <div className="panel stats">
        <div className="stat">
          <span className="k">자동 청구 · D/O 자동 발급</span>
          <span className="row" style={{ gap: 8, fontWeight: 700 }}>
            <span className="sw" aria-hidden style={me.autoInvoice ? undefined : { background: "var(--fill2)" }} />
            {me.autoInvoice ? `입항 ${me.leadDays}일 전 자동 청구` : "자동 청구 꺼짐"}
          </span>
        </div>
        <div className="stat">
          <span className="k">받은 금액</span>
          <span className="mid">{won(me.received)}원</span>
        </div>
        <div className="stat">
          <span className="k">거래 수수료 ({state.config.feeBps / 100}%)</span>
          <span className="mid">{won(me.feesPaid)}원</span>
        </div>
        <div className="stat">
          <span className="k">미수금</span>
          <span className="mid" style={{ color: "var(--ok)" }}>
            0원
          </span>
        </div>
      </div>

      <div className="grid2">
        <div className="panel">
          <div className="ph">
            <h4>최근 청구서 (자동 발행)</h4>
            <Link href="/carrier/invoices" className="muted small">
              전체 보기 →
            </Link>
          </div>
          {mine.length ? (
            <table className="wt">
              <thead>
                <tr>
                  <th>B/L</th>
                  <th>화주</th>
                  <th>입항 예정</th>
                  <th className="r">금액</th>
                  <th>상태</th>
                </tr>
              </thead>
              <tbody>
                {[...mine].filter((i) => i.kind === "MAIN").reverse().slice(0, 6).map((inv) => (
                  <tr key={inv.id} className="link" onClick={() => router.push(`/carrier/invoices/${inv.bl}`)}>
                    <td className="mono">{inv.bl}</td>
                    <td>{state.shippers.find((s) => s.id === inv.shipperId)?.name}</td>
                    <td className="num">{kst(inv.eta)}</td>
                    <td className="r num">{won(invoiceTotal(inv))}</td>
                    <td>{inv.status === "RELEASED" ? <span className="badge b-warn">확정 필요</span> : <StatusBadge inv={inv} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">
              <b>아직 청구서가 없습니다</b>
              <span className="small">가입 화주의 B/L은 입항 {me.leadDays}일 전에 자동으로 청구됩니다</span>
              <Link href="/carrier/arrivals" className="btn sm">
                입항 예정 B/L 보기
              </Link>
            </div>
          )}
        </div>

        <div className="col">
          <div className="panel">
            <div className="ph">
              <h4>처리할 일</h4>
              <span className="badge b-gray">{toFinalize.length + lateNotices.length}건</span>
            </div>
            {lateNotices.map((inv) => (
              <Link key={inv.id + "-late"} href={`/carrier/invoices/new?type=adj&bl=${inv.bl}`} className="item">
                <span className="badge b-acc">터미널 통보</span>
                <div className="grow">
                  <span className="mono">{inv.bl}</span>
                  <div className="muted small">반납 {inv.lateReturnDays}일 지연 · 반납 지연료 청구</div>
                </div>
                <span className="btn sm">청구</span>
              </Link>
            ))}
            {toFinalize.length || lateNotices.length ? (
              toFinalize.map((inv) => (
                <Link key={inv.id} href={`/carrier/invoices/${inv.bl}`} className="item">
                  <span className="badge b-warn">반출 완료</span>
                  <div className="grow mono">{inv.bl}</div>
                  <span className="btn sm">확정</span>
                </Link>
              ))
            ) : (
              <p className="muted small">확정하거나 추가 청구할 건이 없습니다.</p>
            )}
          </div>
          <div className="panel">
            <div className="ph">
              <h4>입항 대기</h4>
              <span className="badge b-gray">{waiting.length}건</span>
            </div>
            {waiting.length ? (
              waiting.map((inv) => (
                <Link key={inv.id} href={`/carrier/invoices/${inv.bl}`} className="item">
                  <StatusBadge inv={inv} />
                  <div className="grow">
                    <span className="mono">{inv.bl}</span>
                    <div className="muted small">
                      {inv.vessel} · {kst(inv.eta)}
                    </div>
                  </div>
                  <span className="num">{won(invoiceTotal(inv))}</span>
                </Link>
              ))
            ) : (
              <p className="muted small">입항을 기다리는 청구서가 없습니다.</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
