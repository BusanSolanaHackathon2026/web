"use client";

import { useRouter } from "next/navigation";
import { Loading, MiniProgress, PageHead, SHIPPER_ID, StatusBadge } from "@/components/ui";
import { invoiceTotal } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

// 화물 목록 (B/L별)
export default function ShipmentsPage() {
  const { state } = useLedger();
  const router = useRouter();
  if (!state) return <Loading />;
  const mine = [...state.invoices.filter((i) => i.kind === "MAIN" && i.shipperId === SHIPPER_ID)].reverse();

  return (
    <main className="page">
      <PageHead title="화물" desc="선사 청구서가 들어온 수입 건입니다. 입항하면 지급과 함께 D/O가 자동으로 발급됩니다." />
      <div className="panel">
        {mine.length ? (
          <table className="wt">
            <thead>
              <tr>
                <th>B/L</th>
                <th>선사</th>
                <th>본선 · 항차</th>
                <th>입항 예정</th>
                <th className="r">금액</th>
                <th>D/O</th>
                <th>상태</th>
                <th>진행</th>
              </tr>
            </thead>
            <tbody>
              {mine.map((inv) => (
                <tr key={inv.id} className="link" onClick={() => router.push(`/shipper/shipments/${inv.bl}`)}>
                  <td className="mono">{inv.bl}</td>
                  <td>{state.carriers.find((c) => c.id === inv.carrierId)?.name}</td>
                  <td>
                    {inv.vessel} {inv.voyage}
                  </td>
                  <td className="num">{kst(inv.eta)}</td>
                  <td className="r num">{won(invoiceTotal(inv))}</td>
                  <td className="mono small">{inv.doId ?? "—"}</td>
                  <td>
                    <StatusBadge inv={inv} />
                  </td>
                  <td>
                    <MiniProgress inv={inv} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <b>청구된 화물이 없습니다</b>
            <span>입항 며칠 전 선사 청구서가 자동으로 들어오면 여기서 진행 상황을 볼 수 있습니다</span>
          </div>
        )}
      </div>
    </main>
  );
}
