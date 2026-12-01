"use client";

import Link from "next/link";
import { QrCode } from "@/components/QrCode";
import { doUrl } from "@/lib/client/doLink";
import { useState } from "react";
import { useParams } from "next/navigation";
import { LinesTable, Loading, StatusBadge, Timeline } from "@/components/ui";
import { adjustmentsOf, invoiceTotal } from "@/lib/domain/engine";
import { AdjustmentList } from "@/components/carrier";
import { useLedger } from "@/lib/client/ledger";
import { kst, won } from "@/lib/labels";

// S4 B/L 타임라인 + D/O
export default function ShipmentPage() {
  const { bl } = useParams<{ bl: string }>();
  const { state } = useLedger();
  if (!state) return <Loading />;
  const inv = state.invoices.find((i) => i.kind === "MAIN" && i.bl === bl);
  const carrier = inv && state.carriers.find((c) => c.id === inv.carrierId);
  const d = inv?.doId ? state.dos.find((x) => x.id === inv.doId) : undefined;

  if (!inv || !carrier)
    return (
      <main className="page">
          <div className="empty">
            <b>청구된 화물이 없습니다</b>
            <span>선사가 청구서를 보내면 여기서 진행 상황을 볼 수 있습니다</span>
          </div>
        </main>
    );

  return (
    <main className="page">
        <Link href="/shipper/shipments" className="muted small">
          ← 화물 목록
        </Link>
        <div className="pagehead">
          <div>
            <div className="row">
              <h1 className="mono">{inv.bl}</h1>
              <StatusBadge inv={inv} />
            </div>
            <p>
              서렌더 B/L · {carrier.name} · {inv.vessel} {inv.voyage} · 부산신항 · 입항 예정 {kst(inv.eta)}
            </p>
          </div>
        </div>
        <div className="panel hero">
          <Timeline inv={inv} />
        </div>
        <div className="grid2e">
          <div className="panel">
            <div className="ph">
              <h4>청구 내역 · {carrier.name}</h4>
              {inv.status === "PENDING_APPROVAL" ? (
                <span className="badge b-warn">승인 대기</span>
              ) : (
                <span className="badge b-ok">{inv.autoApproved ? "자동 승인됨" : "승인됨"}</span>
              )}
            </div>
            <LinesTable lines={inv.lines} extra={inv.extraLines} />
            <div className="sum">
              <span>{inv.settledAt ? "최종 금액" : inv.arrivedAt ? "지급 완료" : "청구 금액"}</span>
              <span className="num">{won(invoiceTotal(inv))}원</span>
            </div>
            <div className="row between small muted">
              <span>{inv.settledAt ? "한도로 돌려준 예약" : "예약 (여유분 포함)"}</span>
              <span className="num">{won(inv.settledAt ? inv.releasedReserve : inv.reserved)}</span>
            </div>
          </div>
          {d ? (
            <div className="panel acc">
              <div className="ph">
                <h4>D/O</h4>
                <span className="badge b-chain">{d.status === "RELEASED" ? "사용됨 · 반출 완료" : "발급됨"}</span>
              </div>
              <div className="row" style={{ alignItems: "flex-start", gap: 14 }}>
                <QrCode value={doUrl(d.id)} size={112} dim={d.status === "RELEASED"} />
                <dl className="kv">
                  <dt>D/O 번호</dt>
                  <dd className="mono">{d.id}</dd>
                  <dt>발급</dt>
                  <dd className="num">{kst(d.issuedAt)}</dd>
                  <dt>보유자</dt>
                  <dd>{state.shippers[0].name}</dd>
                  <dt>컨테이너</dt>
                  <dd className="mono">
                    {d.containers.map((c) => (
                      <div key={c}>{c}</div>
                    ))}
                  </dd>
                  <dt>PDF 해시</dt>
                  <dd className="mono small">{d.pdfHash}</dd>
                </dl>
              </div>
              <div className="row">
                <ShareDo id={d.id} />
                <Link className="btn sm ghost" href={`/do/${d.id}`} target="_blank">
                  기사 화면 보기
                </Link>
              </div>
            </div>
          ) : (
            <div className="panel ghost">
              <div className="ph">
                <h4 className="muted">D/O</h4>
                <span className="badge b-gray">발급 전</span>
              </div>
              <div className="row" style={{ gap: 14 }}>
                <div className="qr off" />
                <p className="muted">배가 입항하면 자동으로 발급됩니다. 따로 신청할 필요가 없습니다.</p>
              </div>
            </div>
          )}
        </div>
        <AdjustmentList list={adjustmentsOf(state, inv)} canApprove />
      </main>
  );
}

// 기사에게 D/O 링크 보내기: 휴대폰이면 공유 시트(문자·카카오톡), 아니면 링크 복사
function ShareDo({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = doUrl(id);
    if (navigator.share) {
      try {
        await navigator.share({ title: `D/O ${id}`, text: "게이트에서 이 QR을 보여 주세요", url });
        return;
      } catch {
        /* 취소하면 복사로 */
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button className="btn sm pri" onClick={share}>
      {copied ? "링크 복사됨" : "기사에게 D/O 보내기"}
    </button>
  );
}
