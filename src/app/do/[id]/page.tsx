"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QrCode } from "@/components/QrCode";
import { Loading } from "@/components/ui";
import { useLedger } from "@/lib/client/ledger";
import { doUrl } from "@/lib/client/doLink";
import { SERVICE, kst } from "@/lib/labels";
import { LogoMark } from "@/components/Logo";

// 트럭 기사용 D/O 화면. 화주가 보낸 링크로 로그인 없이 연다.
// QR 안에는 이 페이지 링크가 들어 있고, 게이트는 그걸 스캔해 체인에서 상태를 확인한다.
export default function DriverDoPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useLedger();
  if (!state) return <Loading />;
  const d = state.dos.find((x) => x.id === decodeURIComponent(id));

  return (
    <>
      <header className="dohead">
        <Link href="/" className="logo">
          <LogoMark />
          {SERVICE}
        </Link>
        <span className="badge b-gray">기사용 D/O</span>
      </header>
      <main className="m-page" style={{ paddingBottom: 32 }}>
        {!d ? (
          <div className="verdict no">
            <span className="big-t">D/O를 찾을 수 없습니다</span>
            <p>링크가 잘못됐거나 아직 발급되지 않았습니다. 화주에게 다시 받아 주세요.</p>
          </div>
        ) : (
          <>
            <div className="doqr">
              {d.status === "ISSUED" ? (
                <span className="badge b-ok" style={{ fontSize: 13 }}>
                  반출 가능 · 게이트에서 보여 주세요
                </span>
              ) : (
                <span className="badge b-gray" style={{ fontSize: 13 }}>
                  사용됨 · {kst(d.releasedAt)} 반출 완료
                </span>
              )}
              <QrCode value={doUrl(d.id)} size={240} dim={d.status !== "ISSUED"} />
              <span className="mono" style={{ fontSize: 18, fontWeight: 600 }}>
                {d.id}
              </span>
              <span className="muted small">화면 밝기를 올리면 더 빨리 읽힙니다</span>
            </div>
            <div className="panel">
              <dl className="kv" style={{ fontSize: 14 }}>
                <dt>반출지</dt>
                <dd>부산신항 3부두 게이트</dd>
                <dt>화주</dt>
                <dd>{state.shippers.find((s) => s.id === d.holderId)?.name}</dd>
                <dt>선사</dt>
                <dd>{state.carriers.find((c) => c.id === d.carrierId)?.name}</dd>
                <dt>B/L</dt>
                <dd className="mono">{d.bl}</dd>
                <dt>발급</dt>
                <dd>{kst(d.issuedAt)}</dd>
              </dl>
            </div>
            <div className="stack">
              <b>실을 컨테이너</b>
              {d.containers.map((c) => (
                <div key={c} className="cbox" style={{ cursor: "default" }}>
                  {c}
                  <small>{d.status === "RELEASED" ? "반출됨" : "대기"}</small>
                </div>
              ))}
            </div>
            <p className="muted small">이 D/O는 한 번만 쓸 수 있습니다. 반출되면 이 화면이 자동으로 &quot;사용됨&quot;으로 바뀝니다.</p>
          </>
        )}
      </main>
    </>
  );
}
