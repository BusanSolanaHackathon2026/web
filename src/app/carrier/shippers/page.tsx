"use client";

import { useState } from "react";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead } from "@/components/ui";
import { invoiceTotal, matchShipper } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { won } from "@/lib/labels";

// 거래 화주: 이 선사 적하목록에 수하인으로 나온 화주만. 화주의 한도·담보 금액은 보여주지 않는다.
export default function CarrierShippersPage() {
  const { state } = useLedger();
  const [invited, setInvited] = useState<string[]>([]);
  if (!state) return <Loading />;
  const rows = state.manifest.filter((m) => m.carrierId === CARRIER_ID);
  const byBiz = new Map<string, typeof rows>();
  rows.forEach((m) => byBiz.set(m.consigneeBizNo, [...(byBiz.get(m.consigneeBizNo) ?? []), m]));
  const mask = (b: string) => b.slice(0, 7) + "*****";

  return (
    <main className="page">
      <PageHead title="거래 화주" desc="우리 적하목록에 수하인으로 올라온 화주입니다. 가입 화주의 B/L은 자동 청구되고 입항 순간 수금됩니다." />
      <div className="panel">
        <table className="wt">
          <thead>
            <tr>
              <th>화주</th>
              <th>사업자번호</th>
              <th>플랫폼</th>
              <th>자동 승인</th>
              <th className="r">B/L</th>
              <th className="r">진행 중 청구</th>
              <th className="r">받은 금액</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {[...byBiz.entries()].map(([biz, ms]) => {
              const shipper = matchShipper(state, ms[0]);
              const invs = state.invoices.filter((i) => i.carrierId === CARRIER_ID && ms.some((m) => m.bl === i.bl));
              const open = invs.filter((i) => !["REPAID", "REJECTED", "SETTLED"].includes(i.status)).reduce((a, i) => a + invoiceTotal(i), 0);
              const recv = invs.reduce((a, i) => a + i.draws.reduce((x, d) => x + d.amount, 0) - i.feeTotal, 0);
              const ruled = shipper?.rule?.carriers.includes(CARRIER_ID);
              return (
                <tr key={biz}>
                  <td>{ms[0].consigneeName}</td>
                  <td className="mono small">{mask(biz)}</td>
                  <td>{shipper ? <span className="badge b-ok">가입</span> : <span className="badge b-gray">미가입</span>}</td>
                  <td>
                    {!shipper ? (
                      "—"
                    ) : ruled ? (
                      <span className="badge b-chain">우리 선사 등록됨</span>
                    ) : (
                      <span className="badge b-warn">미등록 · 승인 필요</span>
                    )}
                  </td>
                  <td className="r num">{ms.length}</td>
                  <td className="r num">{shipper ? won(open) : "—"}</td>
                  <td className="r num">{shipper ? won(recv) : "—"}</td>
                  <td className="r">
                    {!shipper &&
                      (invited.includes(biz) ? (
                        <span className="muted small">안내 보냄</span>
                      ) : (
                        <button className="btn sm" onClick={() => setInvited((x) => [...x, biz])}>
                          가입 안내
                        </button>
                      ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="callout">
        화주의 한도와 담보 금액은 보이지 않습니다. 선사는 &quot;이 청구서가 승인·예약되었는지&quot;만 확인하면 되고, 예약된 청구서는 입항 순간
        지급이 보장됩니다.
      </div>
    </main>
  );
}
