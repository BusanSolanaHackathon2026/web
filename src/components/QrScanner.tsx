"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";

function canUseCamera() {
  return typeof window !== "undefined" && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}

// 카메라로 QR 읽기. 카메라는 HTTPS(또는 localhost)에서만 켜지므로,
// 안 되는 환경에서는 사진을 찍어 올려 읽는 방식으로 대신한다 (HTTP에서도 동작).
export function QrScanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  // 스캐너는 버튼을 눌러야 뜨므로 항상 브라우저에서 렌더링된다
  const [error, setError] = useState<string | null>(() =>
    canUseCamera() ? null : "이 주소에서는 카메라를 켤 수 없습니다 (HTTPS 필요). 아래에서 QR 사진을 찍어 주세요.",
  );
  const done = useRef(false);

  useEffect(() => {
    if (!canUseCamera()) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;
    canvas.current = document.createElement("canvas");
    const tick = () => {
      const v = video.current;
      const c = canvas.current;
      if (done.current || !v || !c) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const w = Math.min(640, v.videoWidth);
        const h = Math.round((v.videoHeight / v.videoWidth) * w);
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, w, h);
        const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
        if (hit?.data) {
          done.current = true;
          onResult(hit.data);
          return;
        }
      }
      timer = setTimeout(tick, 180);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          video.current.play().catch(() => {});
        }
        tick();
      })
      .catch(() => setError("카메라 권한이 없습니다. 아래에서 QR 사진을 찍어 주세요."));
    return () => {
      done.current = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onResult]);

  const fromPhoto = (file: File) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const hit = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      URL.revokeObjectURL(img.src);
      if (hit?.data) onResult(hit.data);
      else setError("사진에서 QR을 찾지 못했습니다. QR이 화면 가운데 오도록 다시 찍어 주세요.");
    };
    img.src = URL.createObjectURL(file);
  };

  return (
    <div className="scanner" role="dialog" aria-modal="true" aria-label="QR 스캔">
      <div className="scanner-top">
        <b>트럭 기사의 D/O QR을 비춰 주세요</b>
        <button className="btn sm ghost-dark" onClick={onClose}>
          닫기
        </button>
      </div>
      <div className="scanner-view">
        {!error && <video ref={video} playsInline muted />}
        {!error && <div className="scanner-frame" aria-hidden />}
        {error && <p className="scanner-msg">{error}</p>}
      </div>
      <label className="btn lg block on-dark scanner-photo">
        QR 사진 찍어서 읽기
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
      </label>
    </div>
  );
}
