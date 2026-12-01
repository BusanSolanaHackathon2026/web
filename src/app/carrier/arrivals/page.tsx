"use client";

import Link from "next/link";
import { CARRIER_ID } from "@/components/carrier";
import { Loading, PageHead, StatusBadge } from "@/components/ui";
import { autoIssueAt, matchShipper, sum, tariffLines } from "@/lib/domain/engine";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

const BL_TYPE = { SURRENDER: "서렌더", SWB: "SWB", EBL: "eB/L" } as const;

// 입항 예정 B/L (선사 시스템에서 연동된 적하목록)
export default function ArrivalsPage() {
  const { state } = useLedger();
  if (!state) return <Loading />;
  const me = state.carriers.find((c) => c.id === CARRIER_ID)!;
  const rows = state.manifest.filter((m) => m.carrierId === CARRIER_ID);

  return (
    <main className="page">
      <PageHead
        title="입항 예정 B/L"
        desc={`적하목록에서 가입 화주의 B/L을 찾아, 입항 ${me.leadDays}일 전에 요율표 기준 예상 청구서를 자동으로 보냅니다.`}
      >
        <Link href="/carrier/settings" className="btn ghost">
          자동 청구 {me.autoInvoice ? "켜짐" : "꺼짐"} · 설정
        </Link>
      </PageHead>
      <div className="panel">
        <table className="wt">
          <thead>
            <tr>
              <th>B/L</th>
              <th>수하인</th>
              <th>본선 · 항차</th>
              <th>입항 예정</th>
              <th>컨테이너</th>
              <th className="r">예상 청구</th>
              <th>청구</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const shipper = matchShipper(state, m);
              const inv = state.invoices.find((i) => i.kind === "MAIN" && i.bl === m.bl);
              const estimate = sum(tariffLines(me, m.containers));
              let claim: React.ReactNode;
              if (!shipper) claim = <span className="badge b-gray">미가입 · 기존 방식</span>;
              else if (inv)
                claim = (
                  <Link href={`/carrier/invoices/${inv.bl}`} className="row" style={{ gap: 6 }}>
                    <StatusBadge inv={inv} />
                    <span className="muted small">{inv.autoIssued ? "자동 발행" : "수동 발행"} →</span>
                  </Link>
                );
              else if (me.autoInvoice) claim = <span className="badge b-info">{kst(autoIssueAt(me, m))} 자동 청구</span>;
              else
                claim = (
                  <Link className="btn sm pri" href={`/carrier/invoices/new?type=main&bl=${m.bl}`}>
                    청구서 작성
                  </Link>
                );
              return (
                <tr key={m.bl}>
                  <td>
                    <div className="mono">{m.bl}</div>
                    <div className="muted small">{BL_TYPE[m.blType]}</div>
                  </td>
                  <td>
                    <div>{m.consigneeName}</div>
                    <div className="small">
                      {shipper ? <span style={{ color: "var(--ok)" }}>● 플랫폼 가입</span> : <span className="muted">○ 미가입</span>}
                    </div>
                  </td>
                  <td>
                    {m.vessel} {m.voyage}
                  </td>
                  <td className="num">{kst(m.eta)}</td>
                  <td className="small">
                    {m.containers.map((c) => `${c.size}ft`).join(" · ")}
                    <div className="muted">{m.cargo}</div>
                  </td>
                  <td className="r num">{shipper ? won(estimate) : "—"}</td>
                  <td>{claim}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        미가입 화주의 B/L은 지금처럼 기존 방식(송금 확인 후 수동 D/O)으로 처리합니다. 거래 화주 화면에서 가입 안내를 보낼 수 있습니다.
      </p>
    </main>
  );
}
