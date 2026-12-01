"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead, StatusBadge } from "@/components/ui";
import { invoiceTotal } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

// 청구서 전체 목록
export default function InvoicesPage() {
  const { state } = useLedger();
  const router = useRouter();
  if (!state) return <Loading />;
  const mine = [...state.invoices.filter((i) => i.carrierId === CARRIER_ID)].reverse();
  return (
    <main className="page">
      <PageHead title="청구서" desc="발행한 부대비용 청구서와 수금 상태입니다. 예상 청구는 자동으로 발행됩니다.">
        <Link href="/carrier/invoices/new" className="btn pri">
          청구서 작성
        </Link>
      </PageHead>
      <div className="panel">
        {mine.length ? (
          <table className="wt">
            <thead>
              <tr>
                <th>B/L</th>
                <th>화주</th>
                <th>본선 · 항차</th>
                <th>발행</th>
                <th className="r">금액</th>
                <th className="r">받은 금액</th>
                <th>D/O</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((inv) => {
                const gross = inv.draws.reduce((a, d) => a + d.amount, 0);
                return (
                  <tr key={inv.id} className="link" onClick={() => router.push(`/carrier/invoices/${inv.bl}`)}>
                    <td>
                      <div className="mono">{inv.id}</div>
                      {inv.kind === "ADJ" && <div className="muted small">추가 청구 · {inv.reason}</div>}
                    </td>
                    <td>{state.shippers.find((s) => s.id === inv.shipperId)?.name}</td>
                    <td>
                      {inv.vessel} {inv.voyage}
                    </td>
                    <td className="num">{kst(inv.issuedAt)}</td>
                    <td className="r num">{won(invoiceTotal(inv))}</td>
                    <td className="r num">{gross ? won(gross - inv.feeTotal) : "—"}</td>
                    <td className="mono small">{inv.kind === "ADJ" ? "" : (inv.doId ?? "—")}</td>
                    <td>{inv.status === "RELEASED" ? <span className="badge b-warn">확정 필요</span> : <StatusBadge inv={inv} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <b>발행한 청구서가 없습니다</b>
          </div>
        )}
      </div>
    </main>
  );
}
