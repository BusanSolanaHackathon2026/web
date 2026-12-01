"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Action, LedgerState } from "@/lib/domain/types";

interface LedgerCtx {
  state: LedgerState | null;
  act: (a: Action) => Promise<boolean>;
  busy: boolean;
  toast: string | null;
}

const Ctx = createContext<LedgerCtx | null>(null);

const POLL_MS = 1500;

// 다른 탭에서 일어난 일(선사 자동 청구 등)도 보이도록 주기적으로 상태를 읽는다.
export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LedgerState | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        const next = (await res.json()) as LedgerState;
        if (alive) setState((cur) => (cur && cur.version === next.version && cur.now === next.now ? cur : next));
      } catch {
        /* 다음 주기에 다시 시도 */
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const act = useCallback(
    async (a: Action) => {
      setBusy(true);
      try {
        const res = await fetch("/api/actions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(a),
        });
        const body = await res.json();
        if (!res.ok) {
          showToast(body.error ?? "처리하지 못했습니다");
          return false;
        }
        setState(body as LedgerState);
        return true;
      } catch {
        showToast("서버에 연결하지 못했습니다");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [showToast],
  );

  return <Ctx.Provider value={{ state, act, busy, toast }}>{children}</Ctx.Provider>;
}

export function useLedger() {
  const c = useContext(Ctx);
  if (!c) throw new Error("LedgerProvider 밖에서 useLedger 사용");
  return c;
}
