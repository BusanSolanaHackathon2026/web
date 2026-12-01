"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

// 실제로 스캔되는 QR (SVG). 값이 바뀌면 다시 그린다.
export function QrCode({ value, size = 160, dim = false }: { value: string; size?: number; dim?: boolean }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0e1b2bff", light: "#ffffffff" } }).then(
      (s) => alive && setSvg(s),
    );
    return () => {
      alive = false;
    };
  }, [value]);
  return (
    <div
      className={`qrbox ${dim ? "dim" : ""}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`QR 코드: ${value}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
