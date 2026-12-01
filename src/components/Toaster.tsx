"use client";

import { useLedger } from "@/lib/client/ledger";

export function Toaster() {
  const { toast } = useLedger();
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      {toast}
    </div>
  );
}
