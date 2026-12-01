"use client";

import { Loading, PageHead } from "@/components/ui";
import { useLedger } from "@/lib/client/ledger";
import { kst } from "@/lib/labels";

// 반출 기록 (체인에 남은 mark_released 이력)
export default function GateHistoryPage() {
  const { state } = useLedger();
  if (!state) return <Loading />;
  const done = state.dos.filter((d) => d.status === "RELEASED").reverse();
  return (
    <main className="page">
      <PageHead title="반출 기록" desc="이 게이트에서 반출 처리한 D/O입니다. 같은 D/O로는 다시 반출할 수 없습니다." />
      <div className="panel">
        {done.length ? (
          <table className="wt">
            <thead>
              <tr>
                <th>반출</th>
                <th>D/O</th>
                <th>B/L</th>
                <th>화주</th>
                <th>선사</th>
                <th>컨테이너</th>
              </tr>
            </thead>
            <tbody>
              {done.map((d) => (
                <tr key={d.id}>
                  <td className="num">{kst(d.releasedAt)}</td>
                  <td className="mono">{d.id}</td>
                  <td className="mono">{d.bl}</td>
                  <td>{state.shippers.find((s) => s.id === d.holderId)?.name}</td>
                  <td>{state.carriers.find((c) => c.id === d.carrierId)?.name}</td>
                  <td className="mono small">{d.containers.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <b>반출 기록이 없습니다</b>
          </div>
        )}
      </div>
    </main>
  );
}
