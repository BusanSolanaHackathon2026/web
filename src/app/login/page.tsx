"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SERVICE } from "@/lib/labels";
import { LogoMark } from "@/components/Logo";

const OPTIONS = [
  { key: "shipper", label: "화주", org: "(주)한빛정밀", cls: "r-shipper", href: "/shipper", desc: "한도, 자동승인 규칙, D/O, 상환" },
  { key: "carrier", label: "선사", org: "해운라인", cls: "r-carrier", href: "/carrier", desc: "자동 청구 현황, 수금, 최종 금액 확정" },
  { key: "gate", label: "터미널 게이트", org: "신항 3부두", cls: "r-gate", href: "/gate", desc: "D/O 확인, 반출 처리" },
] as const;

// 로그인: 데모에서는 지갑 없이 역할별 데모 계정으로 바로 들어간다.
export default function LoginPage() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = OPTIONS.find((o) => o.key === params.get("role"))?.key ?? "shipper";
  const [role, setRole] = useState<string>(initial);
  const target = OPTIONS.find((o) => o.key === role)!;

  return (
    <main className="auth">
      <div className="authbox">
        <Link href="/" className="logo">
          <LogoMark />
          {SERVICE}
        </Link>
        <div>
          <h1 style={{ fontSize: 24 }}>로그인</h1>
          <p className="muted">조직을 고르면 그 조직의 데모 화면으로 들어갑니다.</p>
        </div>
        <div className="rolepick" role="radiogroup" aria-label="조직 유형">
          {OPTIONS.map((o) => (
            <label key={o.key} className={o.cls}>
              <input type="radio" name="role" value={o.key} checked={role === o.key} onChange={() => setRole(o.key)} />
              <span className="av" aria-hidden>
                {o.label.slice(0, 1)}
              </span>
              <span style={{ display: "flex", flexDirection: "column" }}>
                <b>
                  {o.label} · {o.org}
                </b>
                <span className="muted small">{o.desc}</span>
              </span>
            </label>
          ))}
        </div>
        <button className="btn pri lg block" onClick={() => router.push(target.href)}>
          {target.label}로 들어가기
        </button>
        <p className="muted small" style={{ textAlign: "center" }}>
          데모 환경에서는 지갑 연결 없이 데모 계정으로 들어갑니다. 거래 서명은 서버가 역할 키로 대신합니다.
        </p>
      </div>
    </main>
  );
}
