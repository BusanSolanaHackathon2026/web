"use client";

import { useCallback, useState } from "react";
import { QrScanner } from "@/components/QrScanner";
import { Loading } from "@/components/ui";
import { useLedger } from "@/lib/client/ledger";
import { parseDoId } from "@/lib/client/doLink";
import { kst } from "@/lib/labels";

// S6 게이트: 휴대폰·단말기 우선. 운영에서는 터미널 시스템(TOS)이 같은 조회·기록을 API로 하고,
// 이 화면은 게이트 담당자의 확인·예외 처리용이다.
export default function GatePage() {
  const { state, act, busy } = useLedger();
  const [scanning, setScanning] = useState(false);
  const [query, setQuery] = useState<string | null>(null); // 스캔·입력한 원문
  const [manual, setManual] = useState("");
  const [checked, setChecked] = useState<string[]>([]);
  const [justReleased, setJustReleased] = useState<string | null>(null);

  const onScan = useCallback((text: string) => {
    setScanning(false);
    setQuery(text);
    setChecked([]);
    setJustReleased(null);
    navigator.vibrate?.(80);
  }, []);

  if (!state) return <Loading />;

  const reset = () => {
    setQuery(null);
    setChecked([]);
    setJustReleased(null);
    setManual("");
  };

  const id = query ? parseDoId(query) : null;
  const d = id ? state.dos.find((x) => x.id === id) : undefined;
  const shipper = d && state.shippers.find((s) => s.id === d.holderId);
  const carrier = d && state.carriers.find((c) => c.id === d.carrierId);
  const waiting = state.dos.filter((x) => x.status === "ISSUED");
  const allChecked = !!d && d.containers.every((c) => checked.includes(c));

  const release = async () => {
    if (!d) return;
    if (await act({ type: "mark_released", doId: d.id })) {
      setJustReleased(d.id);
      navigator.vibrate?.([60, 40, 60]);
    }
  };

  return (
    <>
      <main className="m-page">
        {/* 1. 대기: 스캔 버튼 */}
        {query === null && (
          <>
            <button className="scanbtn" onClick={() => setScanning(true)}>
              <span className="ico" aria-hidden />
              QR 스캔
              <small>트럭 기사가 보여 주는 D/O QR을 비춰 주세요</small>
            </button>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) onScan(manual);
              }}
            >
              <div className="inp" style={{ flex: 1 }}>
                <input className="mono" aria-label="D/O 번호 직접 입력" placeholder="D/O 번호 직접 입력" value={manual} onChange={(e) => setManual(e.target.value)} />
              </div>
              <button className="btn" type="submit">
                조회
              </button>
            </form>
            <div className="panel">
              <div className="ph">
                <h4>오늘 반출 예정 D/O</h4>
                <span className="badge b-gray">{waiting.length}건</span>
              </div>
              {waiting.length ? (
                waiting.map((w) => (
                  <button key={w.id} className="item" onClick={() => onScan(w.id)}>
                    <div className="grow">
                      <div className="mono">{w.id}</div>
                      <div className="muted small">
                        {state.shippers.find((s) => s.id === w.holderId)?.name} · 컨테이너 {w.containers.length}대
                      </div>
                    </div>
                    <span className="muted small">조회 →</span>
                  </button>
                ))
              ) : (
                <p className="muted small">반출을 기다리는 D/O가 없습니다.</p>
              )}
            </div>
          </>
        )}

        {/* 2. 판정 */}
        {query !== null && !d && (
          <div className="verdict no">
            <span className="big-t">✕ 확인 불가</span>
            <p>체인에 없는 D/O입니다. 위조이거나 아직 발급되지 않았습니다. 트럭을 대기 구역으로 보내 주세요.</p>
            <span className="mono small" style={{ opacity: 0.8, wordBreak: "break-all" }}>
              읽은 값: {query}
            </span>
          </div>
        )}

        {d && d.status === "RELEASED" && justReleased !== d.id && (
          <div className="verdict no">
            <span className="big-t">✕ 이미 반출된 D/O</span>
            <p>{kst(d.releasedAt)}에 반출 처리됐습니다. 같은 QR로는 다시 반출할 수 없습니다.</p>
            <span className="mono">{d.id}</span>
          </div>
        )}

        {d && justReleased === d.id && (
          <div className="verdict done">
            <span className="big-t">✓ 반출 완료</span>
            <p>{kst(d.releasedAt)} · 체인에 기록됐습니다. 이 D/O는 이제 다시 쓸 수 없습니다.</p>
            <span className="mono">{d.id}</span>
          </div>
        )}

        {d && d.status === "ISSUED" && (
          <>
            <div className="verdict ok">
              <span className="big-t">✓ 반출 가능</span>
              <dl className="kv">
                <dt>D/O</dt>
                <dd className="mono">{d.id}</dd>
                <dt>화주</dt>
                <dd>{shipper?.name}</dd>
                <dt>선사</dt>
                <dd>{carrier?.name} · 지급 확인됨</dd>
                <dt>발급</dt>
                <dd>{kst(d.issuedAt)}</dd>
              </dl>
            </div>
            <div className="stack">
              <b>컨테이너 대조 · 트럭에 실린 번호와 맞으면 체크</b>
              {d.containers.map((c) => (
                <label key={c} className="cbox">
                  <input
                    type="checkbox"
                    checked={checked.includes(c)}
                    onChange={(e) => setChecked((xs) => (e.target.checked ? [...xs, c] : xs.filter((x) => x !== c)))}
                  />
                  {c}
                  <small>{checked.includes(c) ? "일치" : "확인 전"}</small>
                </label>
              ))}
            </div>
          </>
        )}
      </main>

      {query !== null && (
        <div className="actionbar">
          {d && d.status === "ISSUED" && justReleased !== d.id ? (
            <>
              <button className="btn" onClick={reset}>
                취소
              </button>
              <button className="btn pri" disabled={busy || !allChecked} onClick={release}>
                {allChecked ? "반출 처리" : `컨테이너 ${checked.length}/${d.containers.length} 확인`}
              </button>
            </>
          ) : (
            <button
              className="btn pri"
              onClick={() => {
                reset();
                setScanning(true);
              }}
            >
              다음 차량 스캔
            </button>
          )}
        </div>
      )}

      {scanning && <QrScanner onResult={onScan} onClose={() => setScanning(false)} />}
    </>
  );
}
