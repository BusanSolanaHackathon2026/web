"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AdjustmentList, FinalizeCard, LinesTable, PaidSummary, SourcePanel } from "@/components/carrier";
import { Loading, StatusBadge, Timeline } from "@/components/ui";
import { adjustmentsOf, invoiceTotal } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

// 청구서 상세 (+ 반출 후 최종 금액 확정)
export default function CarrierInvoicePage() {
  const { bl } = useParams<{ bl: string }>();
  const { state } = useLedger();
  if (!state) return <Loading />;
  const inv = state.invoices.find((i) => i.kind === "MAIN" && i.bl === bl);
  if (!inv)
    return (
      <main className="page">
        <div className="empty">
          <b>청구서를 찾을 수 없습니다</b>
          <Link href="/carrier/invoices" className="btn sm">
            청구서 목록
          </Link>
        </div>
      </main>
    );
  const shipper = state.shippers.find((s) => s.id === inv.shipperId)!;
  const carrier = state.carriers.find((c) => c.id === inv.carrierId)!;
  const d = inv.doId ? state.dos.find((x) => x.id === inv.doId) : undefined;

  return (
    <main className="page">
      <Link href="/carrier/invoices" className="muted small">
        ← 청구서 목록
      </Link>
      <div className="pagehead">
        <div>
          <div className="row">
            <h1 className="mono">{inv.bl}</h1>
            {inv.status === "RELEASED" ? <span className="badge b-warn">확정 필요</span> : <StatusBadge inv={inv} />}
          </div>
          <p>
            {shipper.name} · {inv.vessel} {inv.voyage} · 입항 예정 {kst(inv.eta)}
          </p>
        </div>
      </div>
      <div className="panel hero">
        <Timeline inv={inv} />
      </div>
      <div className="grid2">
        <div className="col">
          {inv.status === "RELEASED" && <FinalizeCard inv={inv} />}
          <div className="panel">
            <div className="ph">
              <h4>
                예상 청구 {inv.autoIssued && <span className="badge b-info" style={{ marginLeft: 6 }}>요율표 자동 발행 · {kst(inv.issuedAt)}</span>}
              </h4>
              {inv.status === "PENDING_APPROVAL" ? (
                <span className="badge b-warn">화주 승인 대기</span>
              ) : inv.status === "REJECTED" ? (
                <span className="badge b-gray">화주 거절</span>
              ) : (
                <span className="badge b-ok">{inv.autoApproved ? "화주 자동 승인" : "화주 승인"}</span>
              )}
            </div>
            <LinesTable lines={inv.lines} extra={inv.extraLines} />
            <div className="sum">
              <span>{inv.settledAt ? "최종 금액" : "청구 금액"}</span>
              <span className="num">{won(invoiceTotal(inv))}원</span>
            </div>
          </div>
          <SourcePanel inv={inv} carrier={carrier} />
        </div>
        <div className="col">
          {inv.lateReturnDays && !adjustmentsOf(state, inv).some((a) => a.lines.some((l) => l.code === "DET")) && (
            <div className="callout">
              <b>터미널 통보</b> · 빈 컨테이너 {inv.containers.length}대 반납 {inv.lateReturnDays}일 지연.{" "}
              <Link href={`/carrier/invoices/new?type=adj&bl=${inv.bl}`} style={{ textDecoration: "underline", fontWeight: 700 }}>
                반납 지연료 추가 청구 →
              </Link>
            </div>
          )}
          <PaidSummary inv={inv} feeBps={state.config.feeBps} />
          <AdjustmentList list={adjustmentsOf(state, inv)} />
          {inv.releasedAt && inv.status !== "RELEASED" && (
            <Link href={`/carrier/invoices/new?type=adj&bl=${inv.bl}`} className="btn block">
              + 추가 청구 작성
            </Link>
          )}
          <div className="panel">
            <div className="ph">
              <h4>D/O</h4>
              {d ? (
                <span className="badge b-chain">{d.status === "RELEASED" ? "반출 완료" : "발급됨"}</span>
              ) : (
                <span className="badge b-gray">발급 전</span>
              )}
            </div>
            {d ? (
              <dl className="kv">
                <dt>번호</dt>
                <dd className="mono">{d.id}</dd>
                <dt>발급</dt>
                <dd className="num">{kst(d.issuedAt)} · 지급과 같은 트랜잭션</dd>
                <dt>반출</dt>
                <dd className="num">{kst(d.releasedAt)}</dd>
              </dl>
            ) : (
              <p className="muted small">입항해서 지급되는 순간 자동으로 발급됩니다. 따로 처리할 일이 없습니다.</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
